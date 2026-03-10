import type { ReactElement } from "react";

export type EmailPayload = {
  to: string | string[];
  subject: string;
  react: ReactElement;
};
