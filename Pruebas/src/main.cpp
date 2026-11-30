/*
 * Planti - Pruebas de hardware
 *
 * Prueba cada componente por separado desde el monitor serial (115200).
 * Usa los mismos pines que MainApp/Planti_ESP32.ino.
 * La bomba NO se prueba aqui. La prueba del relevador solo hace "clic",
 * asi que deja la bomba desconectada de COM y NO.
 */

#include <Arduino.h>
#include <WiFi.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>

// ---------- Pines (iguales a MainApp) ----------
static constexpr uint8_t PIN_HUMEDAD_SUELO = 34;
static constexpr uint8_t PIN_LDR = 35;
static constexpr uint8_t PIN_DHT = 4;
static constexpr uint8_t PIN_RELE = 26;
static constexpr uint8_t OLED_DIRECCION = 0x3C;
static constexpr bool RELE_ACTIVO_EN_LOW = true;

// Solo para la prueba de WiFi
static const char *WIFI_SSID = "TU_WIFI_SSID";
static const char *WIFI_PASSWORD = "TU_WIFI_PASSWORD";

Adafruit_SSD1306 pantalla(128, 64, &Wire, -1);
DHT sensorDht(PIN_DHT, DHT11);
bool pantallaLista = false;

// Lee varias veces y promedia para quitar ruido del ADC
int leerPromedio(uint8_t pin, int muestras = 20) {
  long suma = 0;
  for (int i = 0; i < muestras; i++) {
    suma += analogRead(pin);
    delay(5);
  }
  return suma / muestras;
}

// Espera una tecla en el monitor serial y la regresa
char esperarTecla() {
  while (!Serial.available()) delay(10);
  char c = Serial.read();
  while (Serial.available()) Serial.read();
  return c;
}

bool hayTecla() {
  if (!Serial.available()) return false;
  while (Serial.available()) Serial.read();
  return true;
}

void mostrarEnPantalla(const char *linea1, const char *linea2 = "") {
  if (!pantallaLista) return;
  pantalla.clearDisplay();
  pantalla.setTextSize(1);
  pantalla.setTextColor(SSD1306_WHITE);
  pantalla.setCursor(0, 0);
  pantalla.println("Planti - pruebas");
  pantalla.drawLine(0, 10, 127, 10, SSD1306_WHITE);
  pantalla.setCursor(0, 18);
  pantalla.println(linea1);
  pantalla.setCursor(0, 32);
  pantalla.println(linea2);
  pantalla.display();
}

// ---------- 1. Bus I2C ----------
bool pruebaI2C() {
  Serial.println("\n[I2C] Buscando dispositivos en SDA=21 SCL=22...");
  int encontrados = 0;
  bool hayOled = false;
  for (uint8_t dir = 1; dir < 127; dir++) {
    Wire.beginTransmission(dir);
    if (Wire.endTransmission() == 0) {
      Serial.printf("  Dispositivo en 0x%02X\n", dir);
      encontrados++;
      if (dir == 0x3C || dir == 0x3D) hayOled = true;
    }
  }
  if (encontrados == 0) {
    Serial.println("  FALLA. No hay nada en el bus. Revisa VCC, GND, SDA (21) y SCL (22).");
  } else if (!hayOled) {
    Serial.println("  Aviso. No aparece 0x3C ni 0x3D, revisa que sea la OLED.");
  } else {
    Serial.println("  OK. La pantalla responde.");
  }
  return hayOled;
}

// ---------- 2. Pantalla OLED ----------
bool pruebaOled() {
  Serial.println("\n[OLED] Iniciando pantalla...");
  if (!pantallaLista) {
    pantallaLista = pantalla.begin(SSD1306_SWITCHCAPVCC, OLED_DIRECCION);
  }
  if (!pantallaLista) {
    Serial.println("  FALLA. No inicio en 0x3C. Si el escaner mostro 0x3D, cambia OLED_DIRECCION.");
    return false;
  }
  pantalla.clearDisplay();
  pantalla.fillRect(0, 0, 128, 64, SSD1306_WHITE);
  pantalla.display();
  delay(600);
  pantalla.clearDisplay();
  pantalla.drawRect(0, 0, 128, 64, SSD1306_WHITE);
  pantalla.drawCircle(32, 32, 20, SSD1306_WHITE);
  pantalla.fillCircle(25, 26, 3, SSD1306_WHITE);
  pantalla.fillCircle(39, 26, 3, SSD1306_WHITE);
  pantalla.drawCircleHelper(32, 34, 9, 0x0C, SSD1306_WHITE);
  pantalla.setTextSize(1);
  pantalla.setTextColor(SSD1306_WHITE);
  pantalla.setCursor(64, 20);
  pantalla.println("Hola,");
  pantalla.setCursor(64, 32);
  pantalla.println("soy Planti");
  pantalla.display();
  Serial.println("  OK si la pantalla se puso toda blanca y luego mostro una carita.");
  return true;
}

// ---------- 3. DHT11 ----------
bool pruebaDht() {
  Serial.println("\n[DHT11] Tomando 5 lecturas (una cada 2 s)...");
  int validas = 0;
  for (int i = 1; i <= 5; i++) {
    delay(2000);
    float h = sensorDht.readHumidity();
    float t = sensorDht.readTemperature();
    if (isnan(h) || isnan(t)) {
      Serial.printf("  %d) sin lectura\n", i);
    } else {
      validas++;
      Serial.printf("  %d) temperatura %.1f C   humedad del aire %.0f %%\n", i, t, h);
      char l1[24], l2[24];
      snprintf(l1, sizeof(l1), "Temp %.1f C", t);
      snprintf(l2, sizeof(l2), "Humedad %.0f %%", h);
      mostrarEnPantalla(l1, l2);
    }
  }
  if (validas >= 4) {
    Serial.println("  OK. Sopla cerca del sensor y la humedad deberia subir.");
    return true;
  }
  Serial.println("  FALLA. Revisa VCC a 3V3, GND y DATA a GPIO4. Si es el sensor suelto de 4 pines, falta la resistencia de 10 kOhm.");
  return false;
}

// ---------- 4 y 5. Lecturas analogicas en vivo ----------
void monitorAnalogico(const char *nombre, uint8_t pin, const char *instruccion) {
  Serial.printf("\n[%s] %s\n", nombre, instruccion);
  Serial.println("  Presiona cualquier tecla para terminar.");
  while (!hayTecla()) {
    int crudo = leerPromedio(pin);
    int barras = map(crudo, 0, 4095, 0, 40);
    Serial.printf("  crudo %4d  |", crudo);
    for (int i = 0; i < 40; i++) Serial.print(i < barras ? '#' : ' ');
    Serial.println("|");
    char l1[24];
    snprintf(l1, sizeof(l1), "%s %d", nombre, crudo);
    mostrarEnPantalla(l1, "tecla = salir");
    delay(400);
  }
}

// ---------- 6 y 7. Calibracion ----------
void calibrar(const char *nombre, uint8_t pin, const char *paso1, const char *paso2,
              const char *const1, const char *const2) {
  Serial.printf("\n[Calibrar %s]\n", nombre);
  Serial.printf("  1) %s y presiona una tecla.\n", paso1);
  esperarTecla();
  int valor1 = leerPromedio(pin, 50);
  Serial.printf("     lectura %d\n", valor1);
  Serial.printf("  2) %s y presiona una tecla.\n", paso2);
  esperarTecla();
  int valor2 = leerPromedio(pin, 50);
  Serial.printf("     lectura %d\n", valor2);
  Serial.println("  Copia estas lineas en MainApp/Planti_ESP32.ino");
  Serial.printf("    static constexpr int %s = %d;\n", const1, valor1);
  Serial.printf("    static constexpr int %s = %d;\n", const2, valor2);
  if (abs(valor1 - valor2) < 300) {
    Serial.println("  Aviso. Los dos valores son muy parecidos, revisa la conexion del sensor.");
  }
}

// ---------- 8. Relevador ----------
bool pruebaRele() {
  Serial.println("\n[Relevador] Deja la bomba DESCONECTADA de COM y NO.");
  Serial.println("  Presiona 's' para continuar o cualquier otra tecla para cancelar.");
  if (esperarTecla() != 's') {
    Serial.println("  Cancelado.");
    return false;
  }
  const uint8_t encendido = RELE_ACTIVO_EN_LOW ? LOW : HIGH;
  const uint8_t apagado = RELE_ACTIVO_EN_LOW ? HIGH : LOW;
  for (int i = 1; i <= 3; i++) {
    Serial.printf("  %d) encendido\n", i);
    mostrarEnPantalla("Relevador", "ENCENDIDO");
    digitalWrite(PIN_RELE, encendido);
    delay(1000);
    Serial.printf("  %d) apagado\n", i);
    mostrarEnPantalla("Relevador", "apagado");
    digitalWrite(PIN_RELE, apagado);
    delay(1000);
  }
  Serial.println("  OK si escuchaste 3 clics y el LED del modulo prendio y apago.");
  Serial.println("  Si prende al reves (encendido cuando dice apagado), cambia el jumper o RELE_ACTIVO_EN_LOW.");
  return true;
}

// ---------- 9. WiFi ----------
bool pruebaWifi() {
  Serial.printf("\n[WiFi] Conectando a \"%s\"...\n", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long inicio = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - inicio < 15000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("  FALLA. Revisa el nombre y la contrasena (solo redes de 2.4 GHz).");
    WiFi.disconnect();
    return false;
  }
  Serial.printf("  OK. IP %s   senal %d dBm\n", WiFi.localIP().toString().c_str(), WiFi.RSSI());
  mostrarEnPantalla("WiFi conectado", WiFi.localIP().toString().c_str());
  WiFi.disconnect();
  return true;
}

// ---------- a. Prueba rapida de todo ----------
void pruebaCompleta() {
  Serial.println("\n========== Prueba rapida ==========");
  bool i2c = pruebaI2C();
  bool oled = pruebaOled();
  bool dht = pruebaDht();
  int suelo = leerPromedio(PIN_HUMEDAD_SUELO);
  int luz = leerPromedio(PIN_LDR);
  Serial.printf("\n[Analogicos] suelo %d   luz %d\n", suelo, luz);
  bool sueloOk = suelo > 50 && suelo < 4050;
  bool luzOk = luz > 50 && luz < 4050;
  Serial.println("\n---------- Resumen ----------");
  Serial.printf("  Bus I2C          %s\n", i2c ? "OK" : "FALLA");
  Serial.printf("  Pantalla OLED    %s\n", oled ? "OK" : "FALLA");
  Serial.printf("  DHT11            %s\n", dht ? "OK" : "FALLA");
  Serial.printf("  Sensor de suelo  %s\n", sueloOk ? "OK" : "REVISAR (lectura en el extremo)");
  Serial.printf("  Sensor de luz    %s\n", luzOk ? "OK" : "REVISAR (lectura en el extremo)");
  Serial.println("  Relevador y WiFi se prueban con las opciones 8 y 9.");
}

void mostrarMenu() {
  Serial.println("\n========== Planti, pruebas de hardware ==========");
  Serial.println("  1  Escanear bus I2C");
  Serial.println("  2  Probar pantalla OLED");
  Serial.println("  3  Leer DHT11");
  Serial.println("  4  Ver sensor de suelo en vivo");
  Serial.println("  5  Ver sensor de luz en vivo");
  Serial.println("  6  Calibrar sensor de suelo");
  Serial.println("  7  Calibrar sensor de luz");
  Serial.println("  8  Probar relevador (sin bomba)");
  Serial.println("  9  Probar WiFi");
  Serial.println("  a  Prueba rapida de todo");
  Serial.println("  m  Mostrar este menu");
  Serial.print("Elige una opcion > ");
}

void setup() {
  Serial.begin(115200);
  delay(500);
  pinMode(PIN_RELE, OUTPUT);
  digitalWrite(PIN_RELE, RELE_ACTIVO_EN_LOW ? HIGH : LOW);  // relevador apagado
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);
  Wire.begin(21, 22);
  sensorDht.begin();
  pantallaLista = pantalla.begin(SSD1306_SWITCHCAPVCC, OLED_DIRECCION);
  mostrarEnPantalla("Abre el monitor", "serial 115200");
  mostrarMenu();
}

void loop() {
  if (!Serial.available()) return;
  char opcion = Serial.read();
  if (opcion == '\n' || opcion == '\r') return;
  Serial.println(opcion);
  switch (opcion) {
    case '1': pruebaI2C(); break;
    case '2': pruebaOled(); break;
    case '3': pruebaDht(); break;
    case '4': monitorAnalogico("Suelo", PIN_HUMEDAD_SUELO, "Mete y saca la sonda del agua."); break;
    case '5': monitorAnalogico("Luz", PIN_LDR, "Tapa el sensor con la mano y luego alumbralo."); break;
    case '6':
      calibrar("suelo", PIN_HUMEDAD_SUELO, "Deja la sonda al aire o en tierra seca",
               "Mete la sonda en agua o tierra bien mojada", "ADC_SECO", "ADC_HUMEDO");
      break;
    case '7':
      calibrar("luz", PIN_LDR, "Tapa por completo el sensor de luz",
               "Alumbra el sensor con una lampara o el celular", "ADC_LUZ_OSCURO", "ADC_LUZ_CLARO");
      break;
    case '8': pruebaRele(); break;
    case '9': pruebaWifi(); break;
    case 'a': case 'A': pruebaCompleta(); break;
    case 'm': case 'M': break;
    default: Serial.println("Opcion no valida"); break;
  }
  mostrarMenu();
}
