# GameLife 🎮

**GameLife** is a responsive, browser-based learning and mini-game platform that combines an interactive website experience with Python-powered games. Built using modern web technologies and **Pyodide**, it allows Python game logic to execute directly in the browser without requiring a backend server.

## 🌐 Live Demo

[Visit GameLife](https://aimsmarrow.github.io/GameLife/)

## ✨ Features

### 🎯 Interactive Games

- **Tic-Tac-Toe**
  - Play against a computer opponent (`X` vs. `O`).
  - Smart win detection and blocking logic.
  - Automatic round tracking.

- **Typing Sprint**
  - 60-second typing speed challenge.
  - Multiple typing prompt packs.
  - Real-time character highlighting.
  - Pause and resume functionality.
  - Word progress tracking.
  - Net WPM, Gross WPM, and accuracy statistics.

### 🌐 Complete Website Experience

- Responsive, multi-section landing page.
- Sticky navigation with mobile hamburger menu.
- Interactive hero section with dashboard preview.
- About and Services sections.
- Why Choose Us and How It Works sections.
- Testimonials and interactive FAQ accordion.
- Contact form and final call-to-action.
- Responsive footer.

### ⚡ Additional Features

- Semantic HTML5 structure.
- Search engine optimization (SEO) metadata.
- Open Graph social sharing metadata.
- JSON-LD structured organization data.
- Scroll-reveal animations.
- Custom SVG/PNG browser favicon.

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| HTML5 | Website structure and accessibility |
| CSS3 | Styling, responsive layouts, and animations |
| JavaScript | UI interactions, game controls, timers, and validation |
| Python | Game logic and scoring |
| Pyodide | Running Python directly in the browser through WebAssembly |

## 📁 Project Structure

```text
gamelife/
├── public           # All website images
|   └──Logo.png      
├── index.html       # Main website
├── styles.css       # Website styling
├── script.js        # JavaScript and Python integration
└── README.md        # Project documentation
```

## 🚀 Getting Started

### Prerequisites

- A modern web browser.
- Python 3 or Node.js (depending on your preferred local server).
- An active internet connection for loading Pyodide from its CDN.

### Running Locally

1. Open the project folder.
2. Run the index.html.

## ⚙️ Customization

- **Branding:** Update the website name, logo, contact information, and organization metadata in `index.html`.
- **Typing Prompts:** Modify `PROMPT_PACKS` inside `script.js` to add or change typing challenges.
- **Contact Form:** Connect the form submission handler to a suitable service such as Formspree or your own API.
- **Theme:** Customize colors, fonts, spacing, and other design properties using CSS variables in `styles.css`.

## 📝 Important Notes

- Pyodide may take a few seconds to initialize on the first visit.
- An internet connection is required to load the Pyodide runtime from its CDN.
- Replace placeholder contact information and testimonials before publishing.
- The games execute their Python logic in the browser; no separate Python backend is required.

## 📄 License

This project is currently available without a specified license. Add a `LICENSE` file if you intend to define permissions for using, modifying, and distributing the source code.

---

**Built with HTML, CSS, JavaScript, and Python.**
