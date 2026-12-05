import type { MessageKey } from "./fr";

/** Erreur « traduisible » : porte une clé de message, traduite au moment de répondre à l'utilisateur. */
export class KeyedError extends Error {
  constructor(
    public key: MessageKey,
    public params?: Record<string, string | number>
  ) {
    super(key);
    this.name = "KeyedError";
  }
}
