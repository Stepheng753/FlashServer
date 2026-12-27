# Frontend

React, strict TypeScript and Vite. No router library: each page is a lazily loaded chunk with its own stylesheet, and navigation is ordinary links.

| Path | Contents |
| :--- | :--- |
| `src/pages/<page>/` | One folder per page |
| `src/components/`, `src/lib/` | Navigation bar, API wrapper, theme, formatting, HTML sanitizer |
| `src/styles/shared.css` | Design tokens and shared components |
| `public/static/` | Logo and icons |

Dark mode is stored in `localStorage.theme`. Without a saved choice the system preference applies (the To-Do board starts light). Chart.js and DOMPurify come from npm.

```bash
npm ci
npm run dev     # proxies /api to 127.0.0.1:5000
npm test
npm run build
```
