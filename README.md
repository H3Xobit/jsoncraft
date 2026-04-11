# JSONCraft

Browser-based JSON conversion: turn JSON into **CSV**, **XML**, **YAML**, **TypeScript** types, or a simple **TOML**-style export. Everything runs locally in your tab — no server and no uploads.

## Features

- **CSV:** Arrays of objects become tabular rows; nested objects flatten to dotted keys where needed.
- **XML:** UTF-8 declaration and element nesting for objects and arrays.
- **YAML:** Readable structure without external libraries (suitable for typical config-sized payloads).
- **TypeScript:** Generated `interface` / `type` from JSON object shape.
- **TOML (simple):** Flat-friendly objects; complex nesting is best-effort.
- **Format / minify:** Pretty-print or minify the input JSON before converting.
- **Copy:** One click to copy the output.

## Tech stack

- Plain HTML, CSS, and ES modules (`js/app.js`).
- No build step; open `index.html` or serve the folder with any static server.

## How to use

1. Open `index.html` in a modern browser, **or** from the project folder run:

   ```bash
   npx --yes serve .
   ```

   Then visit the URL shown (often `http://localhost:3000`).

2. Paste JSON in **Input JSON**.

3. Choose **Output format** and click **Convert**.

4. Use **Copy output** to grab the result.

## Live demo

Host the `jsoncraft` folder on GitHub Pages, Netlify, or Vercel (static site). Add your public URL here after deployment:

`https://<your-username>.github.io/<repo>/` or your chosen domain.

## Project layout

```
jsoncraft/
├── index.html
├── css/
│   └── styles.css
├── js/
│   └── app.js
└── README.md
```

## License

Add a `LICENSE` file if you need explicit terms; otherwise treat as your own project.
