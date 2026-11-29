import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StudioBlock } from "@/api/studioApi";
import { useStudio } from "../useStudio";

const api = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }));
vi.mock("@/api/studioApi", async (orig) => ({
  ...(await orig<typeof import("@/api/studioApi")>()),
  studioApi: { load: api.load, save: api.save },
}));

const block = (id: string, title: string): StudioBlock => ({
  id,
  type: "experience",
  collection: "experiences",
  slug: id,
  position: 0,
  draft: null,
  published: { title, company: "Acme" },
  draftDeleted: false,
  pending: false,
  version: 1,
  updatedAt: "",
  publishedAt: "",
});

const schema = {
  "x-studio": { type: "experience" },
  type: "object",
  properties: { title: { type: "string" }, company: { type: "string" } },
};

async function ready() {
  const view = renderHook(() => useStudio(async () => "tok"));
  await act(async () => {
    await view.result.current.reload();
  });
  await waitFor(() => expect(view.result.current.load.phase).toBe("ready"));
  return view;
}

describe("useStudio", () => {
  beforeEach(() => {
    api.load.mockReset();
    api.save.mockReset();
    api.load.mockResolvedValue({
      blocks: [block("b1", "Engineer")],
      schemas: [schema],
    });
  });

  it("discard drops every unsaved edit", async () => {
    const view = await ready();
    act(() =>
      view.result.current.setData("b1", { title: "X", company: "Acme" }),
    );
    expect(view.result.current.dirtyCount).toBe(1);
    await act(async () => {
      await view.result.current.discard();
    });
    expect(view.result.current.dirtyCount).toBe(0);
  });

  it("keeps edits typed while a save is in flight", async () => {
    const view = await ready();
    act(() =>
      view.result.current.setData("b1", { title: "One", company: "Acme" }),
    );
    let finish!: (v: unknown) => void;
    api.save.mockReturnValue(new Promise((r) => (finish = r)));
    let saving!: Promise<boolean>;
    act(() => {
      saving = view.result.current.save();
    });
    await waitFor(() => expect(api.save).toHaveBeenCalled());
    // typed during the request
    act(() =>
      view.result.current.setData("b1", { title: "Two", company: "Acme" }),
    );
    await act(async () => {
      finish({
        blocks: [
          {
            ...block("b1", "Engineer"),
            draft: { title: "One", company: "Acme" },
            version: 2,
            pending: true,
          },
        ],
        removed: [],
      });
      await saving;
    });
    expect(view.result.current.edits.drafts.b1).toEqual({
      title: "Two",
      company: "Acme",
    });
    expect(view.result.current.dirtyCount).toBe(1);
  });
});
