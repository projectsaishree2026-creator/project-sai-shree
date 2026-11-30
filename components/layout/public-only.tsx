import type { ReactNode } from "react";

/**
 * Renders its children everywhere except the admin website editor.
 * The editor is served at a secret URL, so this can't check the path: instead the admin
 * layout renders a [data-admin-shell] marker and globals.css hides [data-public-only] when it's present.
 */
export function PublicOnly({ children }: { children: ReactNode }) {
  return (
    <div data-public-only className="contents">
      {children}
    </div>
  );
}
