const REPO = "https://github.com/Sravanastech/ssp-portfolio";
const CONTACT = "https://sravanasparimi.com/contact/";

let said = false;

interface DevNoteOptions {
  production?: boolean;
  log?: (message: string) => void;
}

/** One friendly console line for developers who open DevTools. Production builds only, once per page load. */
export function devNote({
  production = import.meta.env.PROD,
  log = (message) => console.info(message),
}: DevNoteOptions = {}): void {
  if (!production || said) return;
  said = true;
  try {
    log(
      `Hello, fellow developer. You're reading a site I built myself, and the code is public: ${REPO}\nIf you'd like to talk shop or work together: ${CONTACT}`,
    );
  } catch {
    /* A locked-down console is not worth an error. */
  }
}

export function __resetDevNoteForTests(): void {
  said = false;
}
