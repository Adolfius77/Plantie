/*
 * Planti - Firmware ESP32 DevKit V1
 *
 * Bibliotecas Arduino requeridas:
 *   - ESPAsyncWebServer y AsyncTCP
 *   - ArduinoJson (v6 o v7)
 *   - DHT sensor library (Adafruit)
 *   - Adafruit GFX Library y Adafruit SSD1306
 *   - NoDelay (M-tech Creations)
 *
 * Configure WIFI_SSID, WIFI_PASSWORD, PC_IP y la calibración ADC antes de
 * cargar. Copie el contenido de la compilación React (index.html y assets/)
 * a LittleFS antes de iniciar la aplicación.
 */
#include <Arduino.h>
#include <WiFi.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <LittleFS.h>
#include <NoDelay.h>
#include <math.h>

// ---------- Configuración de red ----------
static const char *WIFI_SSID = "TU_WIFI_SSID";
static const char *WIFI_PASSWORD = "TU_WIFI_PASSWORD";
static const IPAddress PC_IP(192, 168, 1, 100);  // IP del equipo con Recolector_de_datos.py
static constexpr uint16_t PC_TCP_PORT = 5000;

// ---------- Pines ESP32 DevKit V1 ----------
static constexpr uint8_t PIN_HUMEDAD_SUELO = 34;
static constexpr uint8_t PIN_DHT = 4;
static constexpr uint8_t PIN_LDR = 35;
static constexpr uint8_t PIN_RELE_BOMBA = 26;
static constexpr uint8_t DHT_TIPO = DHT11;
static constexpr uint8_t OLED_DIRECCION = 0x3C;
static constexpr bool RELE_ACTIVO_EN_LOW = true;

// Calibre estos extremos con el sensor instalado. Para el sensor de suelo,
// normalmente una lectura menor representa suelo más húmedo.
static constexpr int ADC_SECO = 3500;
static constexpr int ADC_HUMEDO = 1500;
// Supone que el divisor LDR entrega ADC bajo en oscuridad y alto con luz.
// Intercambie estos valores si su circuito tiene la polaridad opuesta.
static constexpr int ADC_LUZ_OSCURO = 0;
static constexpr int ADC_LUZ_CLARO = 4095;

static constexpr uint32_t INTERVALO_SENSORES_MS = 2000;
static constexpr uint32_t INTERVALO_TCP_MS = 5000;
static constexpr uint32_t INTERVALO_OLED_MS = 500;
static constexpr uint32_t TIMEOUT_TCP_MS = 3000;
static constexpr size_t MAX_CUERPO_HTTP = 1024;

// ---------- Estados explícitos del sistema ----------
enum EstadoSistema : uint8_t {
  ESTADO_INIT,
  ESTADO_MONITOREO,
  ESTADO_RIEGO_AUTO,
  ESTADO_RIEGO_MANUAL,
  ESTADO_ALERTA
};

enum EstadoMascota : uint8_t {
  MASCOTA_FELIZ,
  MASCOTA_SEDIENTA,
  MASCOTA_ACALORADA,
  MASCOTA_SUENO,
  MASCOTA_ALERTA
};

struct Parametros {
  int umbralHumedad = 30;
  int tiempoRiego = 5;
  int umbralLuz = 20;
  float tempAlta = 35.0f;
  bool modoAuto = true;
};

struct Instantanea {
  int humedadSuelo;
  float temperatura;
  float humedadAire;
  int luz;
  bool bombaActiva;
  bool sensorAireValido;
  Parametros parametros;
  EstadoMascota estadoMascota;
};

struct CuerpoHttp {
  String contenido;
  bool excedido = false;
};

DHT sensorDht(PIN_DHT, DHT_TIPO);
Adafruit_SSD1306 pantalla(128, 64, &Wire, -1);
bool pantallaDisponible = false;
AsyncWebServer servidor(80);
AsyncClient clienteTcp;

// Los temporizadores de tareas periódicas usan NoDelay. El de conexión TCP
// se inicia únicamente mientras hay un intento de conexión en curso.
noDelay temporizadorSensores(INTERVALO_SENSORES_MS);
noDelay temporizadorTcp(INTERVALO_TCP_MS);
noDelay temporizadorOled(INTERVALO_OLED_MS);
noDelay temporizadorBomba(5000, false);
noDelay temporizadorConexionTcp(TIMEOUT_TCP_MS, false);

portMUX_TYPE muxDatos = portMUX_INITIALIZER_UNLOCKED;
Parametros parametros;
int humedadSuelo = 0;
float temperatura = 0.0f;
float humedadAire = 0.0f;
int nivelLuz = 0;
bool bombaActiva = false;
bool sensorAireValido = false;
EstadoMascota mascota = MASCOTA_ALERTA;
bool solicitudRiegoManual = false;

EstadoSistema estadoSistema = ESTADO_INIT;
String tramaTcpPendiente;
bool conexionTcpPendiente = false;

// ---------- Prototipos ----------
void leerSensores();
void configurarServidorWeb();
void actualizarEstadoMascota();
void procesarMaquinaEstados();
void iniciarRiego(EstadoSistema tipoRiego);
void detenerRiego();
void enviarTramaTcp();
void atenderClienteTcp();
void refrescarPantalla();
Instantanea obtenerInstantanea();
const char *nombreMascota(EstadoMascota estado);
int convertirPorcentaje(int lectura, int extremoBajo, int extremoAlto);
void responderEstado(AsyncWebServerRequest *request);
void recibirCuerpoParametros(AsyncWebServerRequest *request, uint8_t *data,
                             size_t len, size_t index, size_t total);
void actualizarParametros(AsyncWebServerRequest *request);
void solicitarRiegoManual(AsyncWebServerRequest *request);
void responderErrorJson(AsyncWebServerRequest *request, int codigo,
                        const char *mensaje);

// ---------- Utilidades de datos ----------
int convertirPorcentaje(int lectura, int extremoBajo, int extremoAlto) {
  if (extremoBajo == extremoAlto) return 0;
  const long porcentaje =
      (static_cast<long>(lectura - extremoBajo) * 100L) /
      static_cast<long>(extremoAlto - extremoBajo);
  return static_cast<int>(constrain(porcentaje, 0L, 100L));
}

Instantanea obtenerInstantanea() {
  Instantanea copia;
  portENTER_CRITICAL(&muxDatos);
  copia.humedadSuelo = humedadSuelo;
  copia.temperatura = temperatura;
  copia.humedadAire = humedadAire;
  copia.luz = nivelLuz;
  copia.bombaActiva = bombaActiva;
  copia.sensorAireValido = sensorAireValido;
  copia.parametros = parametros;
  copia.estadoMascota = mascota;
  portEXIT_CRITICAL(&muxDatos);
  return copia;
}

const char *nombreMascota(EstadoMascota estado) {
  switch (estado) {
    case MASCOTA_FELIZ: return "feliz";
    case MASCOTA_SEDIENTA: return "sedienta";
    case MASCOTA_ACALORADA: return "acalorada";
    case MASCOTA_SUENO: return "sueno";
    case MASCOTA_ALERTA: return "alerta";
    default: return "alerta";
  }
}

void leerSensores() {
  const int sueloRaw = analogRead(PIN_HUMEDAD_SUELO);
  const int luzRaw = analogRead(PIN_LDR);
  const int suelo = convertirPorcentaje(sueloRaw, ADC_SECO, ADC_HUMEDO);
  const int luz = convertirPorcentaje(luzRaw, ADC_LUZ_OSCURO, ADC_LUZ_CLARO);

  const float nuevaHumedadAire = sensorDht.readHumidity();
  const float nuevaTemperatura = sensorDht.readTemperature();
  const bool dhtValido = isfinite(nuevaHumedadAire) && isfinite(nuevaTemperatura);

  portENTER_CRITICAL(&muxDatos);
  humedadSuelo = suelo;
  nivelLuz = luz;
  sensorAireValido = dhtValido;
  if (dhtValido) {
    humedadAire = nuevaHumedadAire;
    temperatura = nuevaTemperatura;
  }
  portEXIT_CRITICAL(&muxDatos);
}

void actualizarEstadoMascota() {
  const Instantanea datos = obtenerInstantanea();
  EstadoMascota nuevoEstado = MASCOTA_ALERTA;
  if (datos.sensorAireValido) {
    if (datos.temperatura > datos.parametros.tempAlta) {
      nuevoEstado = MASCOTA_ACALORADA;
    } else if (datos.humedadSuelo < datos.parametros.umbralHumedad) {
      nuevoEstado = MASCOTA_SEDIENTA;
    } else if (datos.luz < datos.parametros.umbralLuz) {
      nuevoEstado = MASCOTA_SUENO;
    } else {
      nuevoEstado = MASCOTA_FELIZ;
    }
  }
  portENTER_CRITICAL(&muxDatos);
  mascota = nuevoEstado;
  portEXIT_CRITICAL(&muxDatos);
}

// ---------- Bomba y máquina de estados ----------
void iniciarRiego(EstadoSistema tipoRiego) {
  const Instantanea datos = obtenerInstantanea();
  const uint32_t duracionMs =
      static_cast<uint32_t>(constrain(datos.parametros.tiempoRiego, 1, 300)) * 1000UL;
  const uint8_t nivelEncendido = RELE_ACTIVO_EN_LOW ? LOW : HIGH;
  digitalWrite(PIN_RELE_BOMBA, nivelEncendido);

  portENTER_CRITICAL(&muxDatos);
  bombaActiva = true;
  portEXIT_CRITICAL(&muxDatos);

  temporizadorBomba.setdelay(duracionMs);
  temporizadorBomba.start();
  estadoSistema = tipoRiego;
}

void detenerRiego() {
  const uint8_t nivelApagado = RELE_ACTIVO_EN_LOW ? HIGH : LOW;
  digitalWrite(PIN_RELE_BOMBA, nivelApagado);
  temporizadorBomba.stop();
  portENTER_CRITICAL(&muxDatos);
  bombaActiva = false;
  portEXIT_CRITICAL(&muxDatos);
  estadoSistema = ESTADO_MONITOREO;
}

void procesarMaquinaEstados() {
  switch (estadoSistema) {
    case ESTADO_INIT:
      estadoSistema = ESTADO_MONITOREO;
      break;

    case ESTADO_MONITOREO: {
      const Instantanea datos = obtenerInstantanea();
      if (!datos.sensorAireValido) {
        estadoSistema = ESTADO_ALERTA;
        break;
      }

      bool riegoManual = false;
      portENTER_CRITICAL(&muxDatos);
      riegoManual = solicitudRiegoManual;
      solicitudRiegoManual = false;
      portEXIT_CRITICAL(&muxDatos);

      if (riegoManual) {
        iniciarRiego(ESTADO_RIEGO_MANUAL);
      } else if (datos.parametros.modoAuto &&
                 datos.humedadSuelo < datos.parametros.umbralHumedad) {
        iniciarRiego(ESTADO_RIEGO_AUTO);
      }
      break;
    }

    case ESTADO_RIEGO_AUTO:
    case ESTADO_RIEGO_MANUAL: {
      const Instantanea datos = obtenerInstantanea();
      if (!datos.sensorAireValido) {
        detenerRiego();
        estadoSistema = ESTADO_ALERTA;
      } else if (temporizadorBomba.update()) {
        detenerRiego();
      }
      break;
    }

    case ESTADO_ALERTA: {
      const Instantanea datos = obtenerInstantanea();
      if (datos.sensorAireValido) estadoSistema = ESTADO_MONITOREO;
      break;
    }
  }
}

// ---------- API y servidor estático ----------
void responderErrorJson(AsyncWebServerRequest *request, int codigo,
                        const char *mensaje) {
  StaticJsonDocument<128> doc;
  doc["error"] = mensaje;
  String respuesta;
  serializeJson(doc, respuesta);
  request->send(codigo, "application/json; charset=utf-8", respuesta);
}

void responderEstado(AsyncWebServerRequest *request) {
  const Instantanea datos = obtenerInstantanea();
  StaticJsonDocument<512> doc;
  doc["humedadSuelo"] = datos.humedadSuelo;
  if (datos.sensorAireValido) {
    doc["temperatura"] = datos.temperatura;
    doc["humedadAire"] = datos.humedadAire;
  } else {
    doc["temperatura"] = nullptr;
    doc["humedadAire"] = nullptr;
  }
  doc["luz"] = datos.luz;
  doc["bombaActiva"] = datos.bombaActiva;
  doc["estadoMascota"] = nombreMascota(datos.estadoMascota);

  JsonObject parametrosJson = doc.createNestedObject("parametros");
  parametrosJson["umbralHumedad"] = datos.parametros.umbralHumedad;
  parametrosJson["tiempoRiego"] = datos.parametros.tiempoRiego;
  parametrosJson["umbralLuz"] = datos.parametros.umbralLuz;
  parametrosJson["tempAlta"] = datos.parametros.tempAlta;
  parametrosJson["modoAuto"] = datos.parametros.modoAuto;

  String respuesta;
  serializeJson(doc, respuesta);
  request->send(200, "application/json; charset=utf-8", respuesta);
}

void recibirCuerpoParametros(AsyncWebServerRequest *request, uint8_t *data,
                             size_t len, size_t index, size_t total) {
  CuerpoHttp *cuerpo = static_cast<CuerpoHttp *>(request->_tempObject);
  if (index == 0 && cuerpo == nullptr) {
    cuerpo = new CuerpoHttp();
    request->_tempObject = cuerpo;
  }
  if (cuerpo == nullptr) return;
  if (total > MAX_CUERPO_HTTP || cuerpo->contenido.length() + len > MAX_CUERPO_HTTP) {
    cuerpo->excedido = true;
    return;
  }
  if (!cuerpo->excedido && len > 0) {
    cuerpo->contenido.concat(reinterpret_cast<const char *>(data), len);
  }
}

void actualizarParametros(AsyncWebServerRequest *request) {
  CuerpoHttp *cuerpo = static_cast<CuerpoHttp *>(request->_tempObject);
  request->_tempObject = nullptr;
  if (cuerpo == nullptr) {
    responderErrorJson(request, 400, "Se requiere un objeto JSON");
    return;
  }
  if (cuerpo->excedido) {
    delete cuerpo;
    responderErrorJson(request, 413, "El cuerpo excede el tamaño permitido");
    return;
  }

  StaticJsonDocument<384> doc;
  const DeserializationError error = deserializeJson(doc, cuerpo->contenido);
  delete cuerpo;
  if (error || !doc.is<JsonObject>()) {
    responderErrorJson(request, 400, "JSON inválido");
    return;
  }

  bool tieneCampo = false;
  Parametros nuevos = obtenerInstantanea().parametros;
  if (doc.containsKey("umbralHumedad")) {
    if (!doc["umbralHumedad"].is<int>()) {
      responderErrorJson(request, 400, "umbralHumedad debe ser entero");
      return;
    }
    const int valor = doc["umbralHumedad"].as<int>();
    if (valor < 0 || valor > 100) {
      responderErrorJson(request, 400, "umbralHumedad debe estar entre 0 y 100");
      return;
    }
    nuevos.umbralHumedad = valor;
    tieneCampo = true;
  }
  if (doc.containsKey("tiempoRiego")) {
    if (!doc["tiempoRiego"].is<int>()) {
      responderErrorJson(request, 400, "tiempoRiego debe ser entero");
      return;
    }
    const int valor = doc["tiempoRiego"].as<int>();
    if (valor < 1 || valor > 300) {
      responderErrorJson(request, 400, "tiempoRiego debe estar entre 1 y 300 segundos");
      return;
    }
    nuevos.tiempoRiego = valor;
    tieneCampo = true;
  }
  if (doc.containsKey("umbralLuz")) {
    if (!doc["umbralLuz"].is<int>()) {
      responderErrorJson(request, 400, "umbralLuz debe ser entero");
      return;
    }
    const int valor = doc["umbralLuz"].as<int>();
    if (valor < 0 || valor > 100) {
      responderErrorJson(request, 400, "umbralLuz debe estar entre 0 y 100");
      return;
    }
    nuevos.umbralLuz = valor;
    tieneCampo = true;
  }
  if (doc.containsKey("tempAlta")) {
    if (!doc["tempAlta"].is<float>()) {
      responderErrorJson(request, 400, "tempAlta debe ser numérico");
      return;
    }
    const float valor = doc["tempAlta"].as<float>();
    if (!isfinite(valor) || valor < -20.0f || valor > 80.0f) {
      responderErrorJson(request, 400, "tempAlta debe estar entre -20 y 80 °C");
      return;
    }
    nuevos.tempAlta = valor;
    tieneCampo = true;
  }
  if (doc.containsKey("modoAuto")) {
    if (!doc["modoAuto"].is<bool>()) {
      responderErrorJson(request, 400, "modoAuto debe ser booleano");
      return;
    }
    nuevos.modoAuto = doc["modoAuto"].as<bool>();
    tieneCampo = true;
  }
  if (!tieneCampo) {
    responderErrorJson(request, 400, "No hay parámetros reconocidos para actualizar");
    return;
  }

  portENTER_CRITICAL(&muxDatos);
  parametros = nuevos;
  portEXIT_CRITICAL(&muxDatos);

  StaticJsonDocument<128> respuestaDoc;
  respuestaDoc["ok"] = true;
  respuestaDoc["mensaje"] = "Parámetros actualizados";
  String respuesta;
  serializeJson(respuestaDoc, respuesta);
  request->send(200, "application/json; charset=utf-8", respuesta);
}

void solicitarRiegoManual(AsyncWebServerRequest *request) {
  portENTER_CRITICAL(&muxDatos);
  if (!sensorAireValido) {
    portEXIT_CRITICAL(&muxDatos);
    responderErrorJson(request, 503, "No se puede regar mientras el sensor DHT11 está en alerta");
    return;
  }
  if (bombaActiva || solicitudRiegoManual) {
    portEXIT_CRITICAL(&muxDatos);
    responderErrorJson(request, 409, "Ya hay un riego en curso o pendiente");
    return;
  }
  solicitudRiegoManual = true;
  portEXIT_CRITICAL(&muxDatos);
  request->send(202, "application/json; charset=utf-8",
                "{\"ok\":true,\"mensaje\":\"Riego manual encolado\"}");
}

void configurarServidorWeb() {
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Origin", "*");
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Headers", "Content-Type");

  servidor.on("/api/estado", HTTP_GET, responderEstado);
  servidor.on("/api/parametros", HTTP_OPTIONS, [](AsyncWebServerRequest *request) {
    request->send(204);
  });
  servidor.on("/api/parametros", HTTP_POST, actualizarParametros, nullptr,
               recibirCuerpoParametros);
  servidor.on("/api/regar", HTTP_OPTIONS, [](AsyncWebServerRequest *request) {
    request->send(204);
  });
  servidor.on("/api/regar", HTTP_POST, solicitarRiegoManual);
  servidor.on("/api/estado", HTTP_OPTIONS, [](AsyncWebServerRequest *request) {
    request->send(204);
  });

  if (LittleFS.begin(false)) {
    servidor.serveStatic("/", LittleFS, "/").setDefaultFile("index.html");
  }

  servidor.onNotFound([](AsyncWebServerRequest *request) {
    if (request->method() == HTTP_OPTIONS) {
      request->send(204);
      return;
    }
    if (request->url().startsWith("/api/")) {
      responderErrorJson(request, 404, "Endpoint no encontrado");
      return;
    }
    if (!LittleFS.exists("/index.html")) {
      responderErrorJson(request, 503, "No se encontró la aplicación en LittleFS");
      return;
    }
    request->send(LittleFS, "/index.html", "text/html; charset=utf-8");
  });
  servidor.begin();
}

// ---------- TCP no bloqueante ----------
void enviarTramaTcp() {
  const Instantanea datos = obtenerInstantanea();
  StaticJsonDocument<384> doc;
  doc["humedadSuelo"] = datos.humedadSuelo;
  if (datos.sensorAireValido) {
    doc["temperatura"] = datos.temperatura;
    doc["humedadAire"] = datos.humedadAire;
  } else {
    doc["temperatura"] = nullptr;
    doc["humedadAire"] = nullptr;
  }
  doc["luz"] = datos.luz;
  doc["bombaActiva"] = datos.bombaActiva;
  doc["estadoMascota"] = nombreMascota(datos.estadoMascota);

  String trama;
  serializeJson(doc, trama);
  trama += '\n';

  if (clienteTcp.connected()) {
    clienteTcp.write(trama.c_str(), trama.length());
    return;
  }
  if (conexionTcpPendiente) return;

  tramaTcpPendiente = trama;
  conexionTcpPendiente = true;
  if (!clienteTcp.connect(PC_IP, PC_TCP_PORT)) {
    conexionTcpPendiente = false;
    tramaTcpPendiente = "";
    return;
  }
  temporizadorConexionTcp.start();
}

void atenderClienteTcp() {
  if (!conexionTcpPendiente) return;
  if (clienteTcp.connected()) {
    if (!tramaTcpPendiente.isEmpty()) {
      clienteTcp.write(tramaTcpPendiente.c_str(), tramaTcpPendiente.length());
    }
    tramaTcpPendiente = "";
    conexionTcpPendiente = false;
    temporizadorConexionTcp.stop();
  } else if (temporizadorConexionTcp.update()) {
    clienteTcp.close();
    tramaTcpPendiente = "";
    conexionTcpPendiente = false;
  }
}

// ---------- OLED ----------
void dibujarCara(EstadoMascota estado) {
  const int centroX = 99;
  const int centroY = 48;
  pantalla.drawRoundRect(centroX - 23, centroY - 15, 46, 30, 9, SSD1306_WHITE);
  pantalla.fillCircle(centroX - 10, centroY - 5, 2, SSD1306_WHITE);
  pantalla.fillCircle(centroX + 10, centroY - 5, 2, SSD1306_WHITE);

  if (estado == MASCOTA_FELIZ) {
    pantalla.drawLine(centroX - 9, centroY + 5, centroX, centroY + 10, SSD1306_WHITE);
    pantalla.drawLine(centroX, centroY + 10, centroX + 9, centroY + 5, SSD1306_WHITE);
  } else if (estado == MASCOTA_SEDIENTA) {
    pantalla.drawCircle(centroX, centroY + 7, 4, SSD1306_WHITE);
  } else if (estado == MASCOTA_ACALORADA) {
    pantalla.drawLine(centroX - 8, centroY + 7, centroX + 8, centroY + 7, SSD1306_WHITE);
    pantalla.drawLine(centroX - 16, centroY - 13, centroX - 11, centroY - 17, SSD1306_WHITE);
    pantalla.drawLine(centroX, centroY - 14, centroX + 3, centroY - 19, SSD1306_WHITE);
  } else if (estado == MASCOTA_SUENO) {
    pantalla.drawLine(centroX - 8, centroY + 7, centroX + 8, centroY + 7, SSD1306_WHITE);
    pantalla.setCursor(centroX + 16, centroY - 16);
    pantalla.print("z");
  } else {
    pantalla.drawCircle(centroX, centroY + 7, 3, SSD1306_WHITE);
  }
}

void refrescarPantalla() {
  if (!pantallaDisponible) return;
  const Instantanea datos = obtenerInstantanea();
  pantalla.clearDisplay();
  pantalla.setTextColor(SSD1306_WHITE);
  pantalla.setTextSize(1);
  pantalla.setCursor(0, 0);
  pantalla.print("PLANTI ");
  pantalla.print(nombreMascota(datos.estadoMascota));
  pantalla.setCursor(0, 13);
  pantalla.print("Suelo: ");
  pantalla.print(datos.humedadSuelo);
  pantalla.print('%');
  pantalla.setCursor(0, 25);
  pantalla.print("Temp: ");
  if (datos.sensorAireValido) {
    pantalla.print(datos.temperatura, 1);
    pantalla.print(" C");
  } else {
    pantalla.print("-- C");
  }
  pantalla.setCursor(0, 37);
  pantalla.print("Aire: ");
  if (datos.sensorAireValido) {
    pantalla.print(datos.humedadAire, 0);
    pantalla.print('%');
  } else {
    pantalla.print("--%");
  }
  pantalla.setCursor(0, 49);
  pantalla.print("Luz: ");
  pantalla.print(datos.luz);
  pantalla.print("% B:");
  pantalla.print(datos.bombaActiva ? "ON" : "OFF");
  dibujarCara(datos.estadoMascota);
  pantalla.display();
}

// ---------- Arduino ----------
void setup() {
  Serial.begin(115200);
  pinMode(PIN_RELE_BOMBA, OUTPUT);
  digitalWrite(PIN_RELE_BOMBA, RELE_ACTIVO_EN_LOW ? HIGH : LOW);
  analogReadResolution(12);
  sensorDht.begin();
  Wire.begin();

  pantallaDisponible = pantalla.begin(SSD1306_SWITCHCAPVCC, OLED_DIRECCION);
  if (pantallaDisponible) {
    pantalla.clearDisplay();
    pantalla.display();
  } else {
    Serial.println("No se detectó el OLED SSD1306");
  }

  leerSensores();
  temporizadorSensores.start();
  temporizadorTcp.start();
  temporizadorOled.start();

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  configurarServidorWeb();
  estadoSistema = ESTADO_INIT;
}

void loop() {
  if (temporizadorSensores.update()) leerSensores();
  actualizarEstadoMascota();
  procesarMaquinaEstados();
  atenderClienteTcp();

  if (temporizadorTcp.update() && WiFi.status() == WL_CONNECTED) {
    enviarTramaTcp();
  }
  if (temporizadorOled.update()) refrescarPantalla();
}
