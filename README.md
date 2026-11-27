# Calculator

A small web calculator: a glassy dark UI with a Python backend that does the
arithmetic and error handling. No dependencies beyond the Python standard
library.

## Run

Requires Python 3.9+.

```bash
python server.py           # then open http://127.0.0.1:8000
python server.py 5000      # optional custom port
```

## Structure

```
index.html    # markup
styles.css    # styling
script.js     # UI state, input handling, server calls
server.py     # static file server + calculation API
```

## Features

- Add, subtract, multiply, divide, percent and sign toggle
- Chained calculations (`2 + 3 x 4` evaluates step by step, like a handheld)
- Calculation logic and error handling live in `server.py`
- Friendly errors: "Cannot divide by zero", "Result is too large", "Invalid
  request body"; typing a new digit or `AC` recovers instantly
- Float-noise cleanup (`0.1 + 0.2` shows `0.3`), thousands separators, 12-digit
  input cap, scientific notation for very large or small values
- Keyboard support, responsive layout, respects `prefers-reduced-motion`

## API

`POST /api/calculate` with a JSON body:

```json
{ "left": 7, "operator": "*", "right": 8 }   ->  200 { "result": 56 }
{ "left": 1, "operator": "/", "right": 0 }   ->  400 { "error": "Cannot divide by zero" }
```

Operators: `+`, `-`, `*`, `/`, and `percent` (ignores `right`).

## Keyboard shortcuts

| Key                      | Action         |
| ------------------------ | -------------- |
| `0`-`9`                  | Digits         |
| `.` or `,`               | Decimal point  |
| `+` `-` `*` `/` (or `x`) | Operators      |
| `Enter` or `=`           | Evaluate       |
| `Backspace`              | Delete a digit |
| `Esc`, `Delete` or `C`   | Clear all      |
| `%`                      | Percent        |

## License

[MIT](LICENSE) (c) Muhammad Shahbaz
