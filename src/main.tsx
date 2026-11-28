import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./ui/App"
import "./styles.css"

// The page: the app drawn into #root. Everything on it comes from the seeded generator; nothing is fetched.
const root = document.getElementById("root")
if (!root) throw new Error("the page has no #root to draw into")
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
