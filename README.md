# WebGNSS

A browser-based client for GPS/GNSS modules connected via serial port. Parses NMEA and UBX binary protocols in real time and displays position, satellites, and signal data in an interactive dashboard.

**Live:** [webgnss.github.io](https://webgnss.github.io)

![WebGNSS screenshot](docs/screenshot.png)

## Features

- **WebSerial connection** to GPS/GNSS modules directly from the browser
- **Dual protocol support** - NMEA 0183 text and u-blox UBX binary, with auto-detection
- **Satellite sky plot** - polar chart showing satellite positions by elevation/azimuth, color-coded by constellation
- **Signal strength bars** - SNR per satellite with constellation grouping
- **Live map** - Leaflet-based with position marker and track polyline (configurable tile provider)
- **Data view** - parsed position, velocity, accuracy, fix quality, DOP, UTC time, and raw sentence log
- **u-blox module detection** - auto-identifies u-blox hardware (NEO-6M, NEO-M8N, etc.) and exposes module settings: update rate, output protocol, NAV message enable, save to flash
- **Recording & playback** - record sessions as JSONL (supports both NMEA and UBX), replay with original timing
- **Resizable panels** - drag to resize any panel, layout saved to localStorage
- **Accuracy display** - horizontal accuracy from UBX `hAcc` or estimated from HDOP in NMEA mode

## Browser Requirements

Requires the [Web Serial API](https://caniuse.com/web-serial) - supported in **Chrome**, **Edge**, and **Opera**. Not available in Firefox or Safari.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:5173`, click the device chip in the toolbar, select your serial port, and connect.

### Build

```bash
npm run build        # production build → dist/
npm run preview      # preview the build locally
npm test             # run parser unit tests
```

## Configuration

Map tile provider is configurable via environment variables. Create a `.env.local` to override defaults:

```env
# Default: OpenStreetMap
VITE_TILE_URL=https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png
VITE_TILE_ATTRIBUTION=&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors
VITE_TILE_MAX_ZOOM=19
```

## Supported Protocols

### NMEA 0183

Parsed sentence types: **GGA**, **RMC**, **GSA**, **GSV**, **VTG**, **GLL**

Talker IDs: GP (GPS), GL (GLONASS), GA (Galileo), GB (BeiDou), GN (multi-constellation)

### UBX Binary (u-blox)

Parsed message types:

| Message | Class/ID | Description |
|---------|----------|-------------|
| NAV-PVT | 0x01 0x07 | Position, velocity, time (u-blox 8+) |
| NAV-SOL | 0x01 0x06 | Navigation solution with fix status |
| NAV-POSLLH | 0x01 0x02 | Geodetic position (lat/lon/height) |
| NAV-VELNED | 0x01 0x12 | Velocity in NED frame |
| NAV-STATUS | 0x01 0x03 | Receiver navigation status |
| NAV-SAT | 0x01 0x35 | Satellite information (u-blox 8+) |
| NAV-SVINFO | 0x01 0x30 | Space vehicle info (u-blox 6/7) |
| MON-VER | 0x0A 0x04 | Receiver/software version |

Supported configuration commands: **CFG-RATE**, **CFG-PRT**, **CFG-MSG**, **CFG-CFG**, and **PUBX,41** (NMEA proprietary).

## JSONL Log Format

Recorded sessions are saved as `.jsonl` files - one JSON object per line. Each entry contains a timestamp, protocol identifier, and the parsed message.

### Structure

```json
{
  "ts": 1712765400000,
  "proto": "nmea",
  "raw": "$GPGGA,120000.00,5453.97000,N,02356.10000,E,1,12,0.75,72.5,M,26.6,M,,*52",
  "msg": { "type": "GGA", "talker": "GN", "position": { "lat": 54.8995, "lon": 23.935, ... }, ... }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `ts` | number | Unix timestamp in milliseconds |
| `proto` | `"nmea"` \| `"ubx"` | Source protocol |
| `raw` | string | Original NMEA sentence (NMEA entries only) |
| `msg` | object | Parsed message - structure depends on `msg.type` |

### NMEA message types in `msg`

`GGA`, `RMC`, `GSA`, `GSV`, `VTG`, `GLL` - each with their parsed fields (position, time, satellites, DOP, etc.)

### UBX message types in `msg`

`NAV-PVT`, `NAV-SOL`, `NAV-POSLLH`, `NAV-VELNED`, `NAV-STATUS`, `NAV-SAT`, `NAV-SVINFO`, `MON-VER` - each with decoded fields matching the u-blox protocol specification.

### Example entries

**NMEA GGA (position fix):**
```json
{"ts":1712765400000,"proto":"nmea","raw":"$GNGGA,120000.00,5453.97000,N,02356.10000,E,1,12,0.75,72.5,M,26.6,M,,*52","msg":{"type":"GGA","talker":"GN","time":{"hours":12,"minutes":0,"seconds":0},"position":{"lat":54.8995,"lon":23.935,"altMSL":72.5,"altEllipsoid":99.1},"fixQuality":1,"numSats":12,"hdop":0.75}}
```

**UBX NAV-POSLLH (position with accuracy):**
```json
{"ts":1712765400100,"proto":"ubx","msg":{"type":"NAV-POSLLH","iTOW":432000000,"lon":23.935,"lat":54.8995,"height":99100,"hMSL":72500,"hAcc":3200,"vAcc":4800}}
```

**UBX NAV-SOL (fix status):**
```json
{"ts":1712765400150,"proto":"ubx","msg":{"type":"NAV-SOL","iTOW":432000000,"fTOW":0,"week":2309,"gpsFix":"3d","flags":{"gpsFixOk":true,"diffSoln":false,"wknSet":true,"towSet":true},"pAcc":450,"pDOP":1.2,"numSV":12}}
```

Playback auto-detects format: JSONL files replay with original timing, legacy `.nmea` text files are also supported.


## Contributing

Contributions to WebGNSS are welcome! If you encounter any issues or have suggestions for improvements, please feel free to submit a pull request or open an issue on the project's repository.

## License
This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
MIT
