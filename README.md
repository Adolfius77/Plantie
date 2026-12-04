# 🌱 Planti

Maceta inteligente con ESP32: mide la humedad del suelo, la temperatura, la humedad del aire y la luz; riega sola con una bomba; muestra una mascota animada en una pantalla OLED y tiene una página web propia. Cada lectura se guarda en MySQL para consultar el historial desde una app de escritorio.

## Arquitectura

<img width="1608" height="1033" alt="Arquitectura de Planti" src="https://github.com/user-attachments/assets/83ed7b99-1254-447e-974b-5d19a1bb565c" />

```
 ┌───────────── ESP32 (MainApp) ─────────────┐
 │ Sensores ─► lógica de riego ─► bomba/OLED │
 │ Servidor web (LittleFS) + API /api/*      │──► Navegador (Frontend React)
 └──────────────┬────────────────────────────┘
                │ JSON por TCP (puerto 5000)
                ▼
     Recolector-datos (Python) ──► MySQL (planti_db)
                                        ▲
     Sistema-principal (FastAPI + pywebview) ── historial en ventana de escritorio
```

## Estructura del repositorio

| Carpeta | Contenido |
|---|---|
| `MainApp/` | Firmware del ESP32 (`Planti_ESP32.ino`) |
| `Frontend/` | Interfaz web de la maceta (React + Vite + SCSS). Se compila a un solo `index.html` que se sube a la LittleFS del ESP32 |
| `Recolector-datos/` | Servidor TCP en Python que recibe las lecturas del ESP32 y las inserta en MySQL |
| `Sistema-principal/` | API FastAPI + ventana de escritorio (pywebview) para consultar el historial. `web/` es el código fuente de la página y `dist/` su compilación |
| `Database/` | Script SQL para crear la base de datos |
| `platformio.ini` | Configuración de PlatformIO para compilar y subir el firmware |
| `requirements.txt` | Dependencias de Python |

## Hardware

| Componente | Pin ESP32 |
|---|---|
| Sensor de humedad de suelo (analógico) | GPIO 34 |
| DHT11 (temperatura y humedad del aire) | GPIO 4 |
| LDR (luz) | GPIO 35 |
| Relé de la bomba (activo en LOW) | GPIO 26 |
| Buzzer pasivo (con resistencia de 100 Ω) | GPIO 25 |
| OLED SSD1306 I²C (dirección `0x3C`) | SDA 21 / SCL 22 |

## Requisitos

- [PlatformIO](https://platformio.org/) (extensión de VS Code o CLI)
- Node.js 20 o superior
- Python 3.11 o superior
- MySQL 8

## Puesta en marcha

### 1. Base de datos

```bash
mysql -u root -p < Database/planti_db.sql
```

### 2. Variables de entorno

Copia `.env.example` como `.env` y pon tus datos de MySQL. Los scripts de Python leen las variables del entorno (no cargan el archivo `.env` por sí solos), así que defínelas en la terminal antes de ejecutarlos. Por ejemplo, en PowerShell:

```powershell
Get-Content .env | Where-Object { $_ -match '^\s*[^#].*=' } | ForEach-Object {
  $k, $v = $_ -split '=', 2; Set-Item "env:$k" $v
}
```

### 3. Entorno de Python

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate   |   Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
```

### 4. Firmware del ESP32

1. Edita `MainApp/Planti_ESP32.ino` y cambia `WIFI_SSID`, `WIFI_PASSWORD` y `PC_IP` (la IP de la PC donde corre el recolector).
2. Compila la interfaz web:
   ```bash
   cd Frontend
   npm install
   npm run build        # genera Frontend/dist/index.html
   ```
3. Sube el sistema de archivos y el firmware desde la raíz del proyecto:
   ```bash
   pio run -t uploadfs  # sube Frontend/dist a LittleFS
   pio run -t upload
   pio device monitor   # muestra la IP de Planti
   ```
4. Abre `http://<ip-del-esp32>` en el navegador.

### 5. Recolector de datos

```bash
python Recolector-datos/Recolector_de_datos.py
```

Escucha en `0.0.0.0:5000` y guarda cada lectura que manda el ESP32 en la tabla `lecturas_sensores`.

### 6. Sistema principal (historial)

```bash
python Sistema-principal/Sistema_principal.py
```

Abre una ventana de escritorio con el historial. La API queda en `http://127.0.0.1:8000`.

Para recompilar la página del historial:

```bash
cd Sistema-principal/web
npm install
npm run build        # escribe en Sistema-principal/dist
```

## API

**ESP32** (`http://<ip-del-esp32>`)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/estado` | Lecturas actuales y estado de la mascota |
| POST | `/api/parametros` | Cambia los parámetros de riego |
| POST | `/api/regar` | Riego manual |

**Sistema principal** (`http://127.0.0.1:8000`)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/bd/ultimo` | Última lectura guardada |
| GET | `/api/bd/historial?inicio=…&fin=…` | Lecturas entre dos fechas (ISO 8601) |

## Desarrollo del frontend

Para probar la interfaz sin subirla al ESP32 (las peticiones a `/api` se redirigen a la placa):

```powershell
cd Frontend
$env:ESP32="192.168.1.50"; npm run dev
```
