import { describe, expect, it, vi } from "vitest";
import { __resetDevNoteForTests, devNote } from "../devNote";

describe("devNote", () => {
  it("stays silent outside production builds", () => {
    __resetDevNoteForTests();
    const log = vi.fn();
    devNote({ production: false, log });
    expect(log).not.toHaveBeenCalled();
  });

  it("logs once in production, pointing to the repo and the contact page", () => {
    __resetDevNoteForTests();
    const log = vi.fn();
    devNote({ production: true, log });
    devNote({ production: true, log });
    expect(log).toHaveBeenCalledTimes(1);
    const text = String(log.mock.calls[0][0]);
    expect(text).toContain("https://github.com/Sravanastech/ssp-portfolio");
    expect(text).toContain("https://sravanasparimi.com/contact/");
  });

  it("never throws when the console is unavailable", () => {
    __resetDevNoteForTests();
    const log = vi.fn(() => {
      throw new Error("no console");
    });
    expect(() => devNote({ production: true, log })).not.toThrow();
  });
});
