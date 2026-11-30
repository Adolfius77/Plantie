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
static const char *WIFI_SSID = "";
static const char *WIFI_PASSWORD = "";
static const IPAddress PC_IP(0, 0, 0, 0);  // IP del equipo con Recolector_de_datos.py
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
static constexpr uint32_t INTERVALO_OLED_MS = 80;   // unos 12 cuadros por segundo para las animaciones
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
noDelay temporizadorIp(10000);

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
const char *nombreSistema(EstadoSistema estado);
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

// Nombre del estado de la máquina de estados, para la interfaz web
const char *nombreSistema(EstadoSistema estado) {
  switch (estado) {
    case ESTADO_INIT: return "init";
    case ESTADO_MONITOREO: return "monitoreo";
    case ESTADO_RIEGO_AUTO: return "riego_auto";
    case ESTADO_RIEGO_MANUAL: return "riego_manual";
    case ESTADO_ALERTA: return "alerta";
    default: return "alerta";
  }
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
  // BOMBA PENDIENTE. Descomentar cuando la bomba esté conectada.
  // const uint8_t nivelEncendido = RELE_ACTIVO_EN_LOW ? LOW : HIGH;
  // digitalWrite(PIN_RELE_BOMBA, nivelEncendido);

  portENTER_CRITICAL(&muxDatos);
  bombaActiva = true;
  portEXIT_CRITICAL(&muxDatos);

  temporizadorBomba.setdelay(duracionMs);
  temporizadorBomba.start();
  estadoSistema = tipoRiego;
}

void detenerRiego() {
  // BOMBA PENDIENTE. Descomentar cuando la bomba esté conectada.
  // const uint8_t nivelApagado = RELE_ACTIVO_EN_LOW ? HIGH : LOW;
  // digitalWrite(PIN_RELE_BOMBA, nivelApagado);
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

      // BOMBA PENDIENTE. Mientras la bomba no esté conectada el sistema
      // solo monitorea y nunca entra a los estados de riego.
      // Descomentar este bloque cuando la bomba esté conectada.
      // bool riegoManual = false;
      // portENTER_CRITICAL(&muxDatos);
      // riegoManual = solicitudRiegoManual;
      // solicitudRiegoManual = false;
      // portEXIT_CRITICAL(&muxDatos);
      //
      // if (riegoManual) {
      //   iniciarRiego(ESTADO_RIEGO_MANUAL);
      // } else if (datos.parametros.modoAuto &&
      //            datos.humedadSuelo < datos.parametros.umbralHumedad) {
      //   iniciarRiego(ESTADO_RIEGO_AUTO);
      // }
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
  doc["estadoSistema"] = nombreSistema(estadoSistema);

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
  // BOMBA PENDIENTE. Descomentar cuando la bomba esté conectada.
  // servidor.on("/api/regar", HTTP_POST, solicitarRiegoManual);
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
// La pantalla solo muestra la cara de Planti, animada a unos 12 cuadros por segundo.
// Cada estado tiene su propia animación y todos respiran y parpadean.
uint32_t proximoParpadeo = 3000;
uint32_t finParpadeo = 0;

void lineaGruesa(int x0, int y0, int x1, int y1) {
  pantalla.drawLine(x0, y0, x1, y1, SSD1306_WHITE);
  pantalla.drawLine(x0, y0 + 1, x1, y1 + 1, SSD1306_WHITE);
  pantalla.drawLine(x0, y0 + 2, x1, y1 + 2, SSD1306_WHITE);
}

// Ojos abiertos. miradaY mueve las pupilas hacia arriba o abajo
void ojosAbiertos(int dx, int dy, int miradaY) {
  pantalla.fillCircle(40 + dx, 24 + dy, 8, SSD1306_WHITE);
  pantalla.fillCircle(88 + dx, 24 + dy, 8, SSD1306_WHITE);
  pantalla.fillCircle(43 + dx, 21 + dy + miradaY, 2, SSD1306_BLACK);
  pantalla.fillCircle(91 + dx, 21 + dy + miradaY, 2, SSD1306_BLACK);
}

void ojosCerrados(int dx, int dy) {
  lineaGruesa(31 + dx, 24 + dy, 49 + dx, 24 + dy);
  lineaGruesa(79 + dx, 24 + dy, 97 + dx, 24 + dy);
}

// Ojos felices en forma de arco, como cuando sonríe mucho
void ojosContentos(int dx, int dy) {
  for (int r = 7; r <= 9; r++) {
    pantalla.drawCircleHelper(40 + dx, 28 + dy, r, 0x03, SSD1306_WHITE);
    pantalla.drawCircleHelper(88 + dx, 28 + dy, r, 0x03, SSD1306_WHITE);
  }
}

void gota(int x, int y) {
  pantalla.fillTriangle(x - 4, y, x + 4, y, x, y - 9, SSD1306_WHITE);
  pantalla.fillCircle(x, y + 1, 4, SSD1306_WHITE);
}

// Cara feliz de Planti, dibujo a mano convertido a 128x64 de 1 bit
static const unsigned char CARA_FELIZ[] PROGMEM = {
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x07, 0x00, 0x00,
  0x00, 0x00, 0x03, 0xFF, 0xFE, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x3F, 0xFF, 0xF3, 0xE0, 0x00,
  0x00, 0x01, 0x1F, 0xFF, 0xFF, 0xFF, 0x00, 0x00, 0x00, 0x00, 0x1F, 0xFF, 0xFF, 0xFF, 0xF8, 0x00,
  0x00, 0x0F, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0x00, 0x00, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFE, 0x00,
  0x00, 0x3F, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xC0, 0x00, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xEF, 0x00,
  0x00, 0x7F, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xC0, 0x00, 0x7F, 0xFF, 0xFF, 0xFF, 0xFF, 0xFB, 0x00,
  0x00, 0xFF, 0xFE, 0x00, 0x01, 0xFF, 0xFF, 0x80, 0x00, 0x3F, 0xFF, 0xFC, 0x00, 0x03, 0xFC, 0x00,
  0x00, 0xDF, 0xC0, 0x00, 0x00, 0x01, 0xFF, 0x00, 0x00, 0x0F, 0xF8, 0x00, 0x00, 0x00, 0xFE, 0x00,
  0x00, 0x3F, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1F, 0x00,
  0x00, 0x7C, 0x00, 0x0F, 0xFF, 0xFF, 0xC0, 0x00, 0x00, 0x01, 0xFF, 0xFF, 0xFE, 0x00, 0x07, 0x00,
  0x00, 0x30, 0x00, 0x1F, 0xFF, 0xFF, 0xE0, 0x00, 0x00, 0x01, 0xFF, 0xFF, 0xFE, 0x00, 0x01, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1C, 0x00, 0x00, 0x0E, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x7F, 0xFF, 0x80, 0x1E, 0x00, 0x00, 0x1E, 0x07, 0xFF, 0xFF, 0xC0, 0x00, 0x00,
  0x00, 0x00, 0x01, 0xFF, 0xFF, 0xFF, 0x8F, 0x00, 0x00, 0x3C, 0x7F, 0xFF, 0xFF, 0xF0, 0x00, 0x00,
  0x00, 0x00, 0x07, 0xFF, 0xFF, 0xFF, 0xCF, 0x00, 0x00, 0x38, 0x7F, 0xFF, 0xFE, 0xFC, 0x00, 0x00,
  0x00, 0x00, 0x0F, 0x0F, 0xFF, 0xDE, 0x07, 0x00, 0x00, 0x38, 0x1E, 0x7F, 0xFE, 0x1E, 0x00, 0x00,
  0x00, 0x00, 0x3C, 0x0F, 0xFF, 0xCF, 0x07, 0x00, 0x00, 0x18, 0x1E, 0x7F, 0xFE, 0x07, 0x80, 0x00,
  0x00, 0x00, 0x78, 0x0F, 0xFF, 0xC7, 0x06, 0x00, 0x00, 0x1C, 0x3C, 0x7F, 0xFE, 0x07, 0xC0, 0x00,
  0x00, 0x00, 0xFF, 0x8F, 0xFF, 0x83, 0x86, 0x00, 0x00, 0x0C, 0x38, 0x7F, 0xFF, 0xFE, 0xC0, 0x00,
  0x00, 0x00, 0x0F, 0xFF, 0xFF, 0xFF, 0x80, 0x00, 0x00, 0x00, 0x7F, 0xFF, 0xFF, 0xFC, 0x00, 0x00,
  0x00, 0x00, 0x03, 0xFF, 0xFF, 0xFF, 0xC0, 0x00, 0x00, 0x00, 0x7F, 0xFF, 0xFF, 0xF0, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x18, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x30, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x70, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xE0, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xC0, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x80, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x80, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x07, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x07, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0E, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x60, 0x0E, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xE0, 0x1C, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xC0, 0x1C, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x07, 0x80, 0x38, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1F, 0x00, 0x38, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFE, 0x00, 0x70, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x07, 0xF8, 0x00, 0x70, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xFF, 0xE0, 0x00, 0x60, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x38, 0x00, 0x00, 0x00, 0x01, 0xFF, 0xFF, 0x00, 0x00, 0xE0, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x3F, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xF0, 0x00, 0x00, 0xE0, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x3F, 0xFF, 0xFF, 0xFF, 0xFF, 0xFC, 0x00, 0x00, 0x00, 0xC0, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x3F, 0xFF, 0xFF, 0xFF, 0xFC, 0x00, 0x00, 0x00, 0x00, 0xC0, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x1C, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xC0, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x1C, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xC0, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x80, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x80, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x80, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00
};

// Gatito triste que maulla, dibujado con primitivas (no usa bitmap).
// Ciclo de 1.8 s, la boca se abre durante 1 s y luego descansa.
void dibujarGatito(uint32_t t, int dy, bool parpadea) {
  const uint32_t ciclo = t % 1800;
  const float abre = (ciclo < 1000) ? sinf(ciclo * 3.14159f / 1000.0f) : 0.0f;
  const int h = (int)roundf(abre * 9.0f);

  // Orejas, luego el relleno de la cabeza tapa lo que sobra de sus bases
  pantalla.drawTriangle(31, 26 + dy, 33, 3 + dy, 54, 14 + dy, SSD1306_WHITE);
  pantalla.drawTriangle(97, 26 + dy, 95, 3 + dy, 74, 14 + dy, SSD1306_WHITE);
  pantalla.fillRoundRect(28, 12 + dy, 72, 48, 18, SSD1306_BLACK);
  pantalla.drawRoundRect(28, 12 + dy, 72, 48, 18, SSD1306_WHITE);
  pantalla.drawRoundRect(29, 13 + dy, 70, 46, 17, SSD1306_WHITE);
  pantalla.fillTriangle(37, 19 + dy, 38, 10 + dy, 46, 15 + dy, SSD1306_WHITE);
  pantalla.fillTriangle(91, 19 + dy, 90, 10 + dy, 82, 15 + dy, SSD1306_WHITE);

  // Ojos grandes con brillo
  const int ojosX[2] = {50, 78};
  const int pupilaX[2] = {51, 77};
  for (int i = 0; i < 2; i++) {
    if (parpadea) {
      pantalla.drawFastHLine(ojosX[i] - 8, 33 + dy, 17, SSD1306_WHITE);
      pantalla.drawFastHLine(ojosX[i] - 8, 34 + dy, 17, SSD1306_WHITE);
    } else {
      pantalla.fillCircle(ojosX[i], 32 + dy, 8, SSD1306_WHITE);
      pantalla.fillCircle(pupilaX[i], 34 + dy, 5, SSD1306_BLACK);
      pantalla.fillCircle(pupilaX[i] + 2, 30 + dy, 1, SSD1306_WHITE);
    }
  }
  // Cejas tristes, el extremo interior queda mas alto
  pantalla.drawLine(42, 22 + dy, 58, 17 + dy, SSD1306_WHITE);
  pantalla.drawLine(86, 22 + dy, 70, 17 + dy, SSD1306_WHITE);

  // Nariz y boca
  pantalla.fillTriangle(61, 40 + dy, 67, 40 + dy, 64, 44 + dy, SSD1306_WHITE);
  if (h > 1) {
    pantalla.fillRoundRect(57, 45 + dy, 14, h + 3, 4, SSD1306_WHITE);
    pantalla.fillRoundRect(58, 46 + dy, 12, h + 1, 3, SSD1306_BLACK);
  } else {
    pantalla.drawLine(64, 44 + dy, 64, 46 + dy, SSD1306_WHITE);
    pantalla.drawLine(64, 46 + dy, 60, 48 + dy, SSD1306_WHITE);
    pantalla.drawLine(64, 46 + dy, 68, 48 + dy, SSD1306_WHITE);
  }

  // Bigotes
  pantalla.drawLine(26, 40 + dy, 14, 37 + dy, SSD1306_WHITE);
  pantalla.drawLine(26, 44 + dy, 14, 44 + dy, SSD1306_WHITE);
  pantalla.drawLine(26, 48 + dy, 14, 51 + dy, SSD1306_WHITE);
  pantalla.drawLine(101, 40 + dy, 113, 37 + dy, SSD1306_WHITE);
  pantalla.drawLine(101, 44 + dy, 113, 44 + dy, SSD1306_WHITE);
  pantalla.drawLine(101, 48 + dy, 113, 51 + dy, SSD1306_WHITE);

  // Gota que cae junto a la cara
  gota(120, 10 + (t % 1400) * 30 / 1400);
}

void dibujarCara(EstadoMascota estado) {
  const uint32_t t = millis();
  // Respiración, la cara sube y baja un par de pixeles
  const int dy = (int)roundf(sinf(t / 650.0f) * 1.6f);
  int dx = 0;

  // Parpadeo cada 3 a 6 segundos
  if (t >= proximoParpadeo) {
    finParpadeo = t + 140;
    proximoParpadeo = t + 3000 + (esp_random() % 3000);
  }
  const bool parpadea = t < finParpadeo;

  switch (estado) {
    case MASCOTA_FELIZ: {
      // Dibujo a mano, respira con dy y parpadea tapando los ojos un instante
      pantalla.drawBitmap(0, dy, CARA_FELIZ, 128, 64, SSD1306_WHITE);
      if (parpadea) {
        pantalla.fillRect(8, 12 + dy, 112, 11, SSD1306_BLACK);
        pantalla.drawFastHLine(24, 19 + dy, 30, SSD1306_WHITE);
        pantalla.drawFastHLine(76, 19 + dy, 30, SSD1306_WHITE);
      }
      break;
    }

    case MASCOTA_SEDIENTA: {
      dibujarGatito(t, dy, parpadea);
      break;
    }

    case MASCOTA_ACALORADA: {
      ojosCerrados(dx, dy);
      // Boca abierta que jadea
      const int r = 6 + (int)roundf((sinf(t / 180.0f) + 1.0f) * 1.2f);
      pantalla.drawCircle(64 + dx, 47 + dy, r, SSD1306_WHITE);
      pantalla.drawCircle(64 + dx, 47 + dy, r - 1, SSD1306_WHITE);
      // Gotas de sudor que escurren por los lados
      const int a = (t % 1600) * 26 / 1600;
      const int b = ((t + 800) % 1600) * 26 / 1600;
      gota(12, 12 + a);
      gota(116, 12 + b);
      break;
    }

    case MASCOTA_SUENO: {
      ojosCerrados(dx, dy);
      // Ronquido, la boca crece y se encoge despacio
      const int r = 3 + (int)roundf((sinf(t / 900.0f) + 1.0f) * 1.5f);
      pantalla.drawCircle(64 + dx, 47 + dy, r, SSD1306_WHITE);
      // Tres z que suben una tras otra
      for (int i = 0; i < 3; i++) {
        const uint32_t fase = (t + i * 800) % 2400;
        const int sube = fase * 22 / 2400;
        pantalla.setTextSize(i == 0 ? 2 : 1);
        pantalla.setCursor(100 + i * 8, 34 - sube);
        pantalla.print('z');
      }
      pantalla.setTextSize(1);
      break;
    }

    default: {  // MASCOTA_ALERTA, el DHT11 no responde
      lineaGruesa(33 + dx, 17 + dy, 47 + dx, 30 + dy);
      lineaGruesa(47 + dx, 17 + dy, 33 + dx, 30 + dy);
      lineaGruesa(81 + dx, 17 + dy, 95 + dx, 30 + dy);
      lineaGruesa(95 + dx, 17 + dy, 81 + dx, 30 + dy);
      lineaGruesa(54 + dx, 47 + dy, 74 + dx, 47 + dy);
      // El signo de admiración parpadea
      if ((t / 400) % 2 == 0) {
        pantalla.setTextSize(2);
        pantalla.setCursor(110, 2);
        pantalla.print('!');
        pantalla.setTextSize(1);
      }
      break;
    }
  }
}

void refrescarPantalla() {
  if (!pantallaDisponible) return;
  const Instantanea datos = obtenerInstantanea();
  pantalla.clearDisplay();
  pantalla.setTextColor(SSD1306_WHITE);
  dibujarCara(datos.estadoMascota);
  pantalla.display();
}

// ---------- WiFi ----------
// Se llaman solos cuando el WiFi se conecta o se cae
void alConectarWifi(WiFiEvent_t evento, WiFiEventInfo_t info) {
  Serial.print("WiFi conectado. Abre en el navegador http://");
  Serial.println(WiFi.localIP());
}

void alDesconectarWifi(WiFiEvent_t evento, WiFiEventInfo_t info) {
  Serial.print("WiFi desconectado, motivo ");
  Serial.println(info.wifi_sta_disconnected.reason);
}

// ---------- Arduino ----------
void setup() {
  Serial.begin(115200);
  // El pin del relevador se deja configurado y apagado aunque la bomba
  // todavía no esté conectada, para que el relevador no se active solo.
  pinMode(PIN_RELE_BOMBA, OUTPUT);
  digitalWrite(PIN_RELE_BOMBA, RELE_ACTIVO_EN_LOW ? HIGH : LOW);
  analogReadResolution(12);
  sensorDht.begin();
  Wire.begin();
  Wire.setClock(400000);  // I2C rápido para que la animación se vea fluida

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

  // Olvida la sesión anterior para que el módem no rechace la conexión
  // cuando el ESP32 se reinicia varias veces seguidas.
  WiFi.persistent(false);
  WiFi.disconnect(true, true);
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(true);
  WiFi.onEvent(alConectarWifi, ARDUINO_EVENT_WIFI_STA_GOT_IP);
  WiFi.onEvent(alDesconectarWifi, ARDUINO_EVENT_WIFI_STA_DISCONNECTED);
  Serial.println("Conectando al WiFi...");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  temporizadorIp.start();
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

  // Recuerda la IP cada 10 s por si el monitor serial se abrió tarde
  if (temporizadorIp.update() && WiFi.status() == WL_CONNECTED) {
    Serial.print("IP de Planti http://");
    Serial.println(WiFi.localIP());
  }
}