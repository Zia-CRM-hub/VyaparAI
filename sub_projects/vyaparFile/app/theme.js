// Applies the saved or system colour theme before first paint (kept in a file so the CSP can ban inline scripts).
try { var t = localStorage.getItem("vf-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); document.documentElement.setAttribute("data-theme", t); } catch (e) {}
