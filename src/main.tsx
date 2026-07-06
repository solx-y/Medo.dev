import * as Sentry from "@sentry/react";
import { createRoot } from "react-dom/client";
import { ClerkProvider } from "@clerk/clerk-react";
import App from "./App.tsx";
import { AppWrapper } from "./components/common/PageMeta.tsx";
import "./index.css";

Sentry.init({
  dsn: import.meta.env['VITE_SENTRY_DSN'] as string | undefined,
  environment: import.meta.env.MODE,
});

const clerkPublishableKey = import.meta.env['VITE_CLERK_PUBLISHABLE_KEY'] as string;

createRoot(document.getElementById("root")!).render(
  <Sentry.ErrorBoundary fallback={<p>应用发生错误，请刷新页面重试</p>}>
    <ClerkProvider publishableKey={clerkPublishableKey}>
      <AppWrapper>
        <App />
      </AppWrapper>
    </ClerkProvider>
  </Sentry.ErrorBoundary>
);
