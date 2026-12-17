import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";
import { AppProviders } from "@/app/providers/app-providers";
import { router } from "@/app/router/router";
import { envResult } from "@/lib/env";
import "@/styles/globals.css";

const root = createRoot(document.getElementById("root") as HTMLElement);

if (envResult.ok) {
  root.render(
    <StrictMode>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </StrictMode>,
  );
} else {
  // Misconfiguration is a developer error: explain it instead of a blank page.
  root.render(
    <main style={{ fontFamily: "system-ui", padding: 32, maxWidth: 640 }}>
      <h1>Configuration required</h1>
      <p>Set the following in apps/web/.env.local (see .env.example):</p>
      <ul>
        {envResult.issues.map((issue) => (
          <li key={issue}>{issue}</li>
        ))}
      </ul>
    </main>,
  );
}
