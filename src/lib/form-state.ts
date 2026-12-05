/** State returned by server actions used with `StatefulForm`. Success redirects instead. */
export type SimpleFormState = {
  status: "idle" | "error";
  message?: string;
};
