import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HistoryDrawer from "../HistoryDrawer";
import { ReleasesDrawer } from "../ReleaseUi";
import type { StudioModel } from "../useStudio";

const api = vi.hoisted(() => ({
  history: vi.fn(),
  restore: vi.fn(),
  rollback: vi.fn(),
}));
vi.mock("@/api/studioApi", async (orig) => ({
  ...(await orig<typeof import("@/api/studioApi")>()),
  studioApi: api,
}));

const getToken = async () => "tok";

describe("HistoryDrawer", () => {
  beforeEach(() => vi.resetAllMocks());

  it("lists revisions and restores one into the draft", async () => {
    api.history.mockResolvedValue({
      blockId: "b1",
      revisions: [
        {
          rev: 3,
          data: { title: "C" },
          createdBy: null,
          createdAt: "2026-01-03T00:00:00Z",
        },
        {
          rev: 2,
          data: { title: "B" },
          createdBy: null,
          createdAt: "2026-01-02T00:00:00Z",
        },
      ],
    });
    const restored = { id: "b1", type: "experience", draft: { title: "B" } };
    api.restore.mockResolvedValue(restored);
    const studio = {
      blocks: [],
      edits: { drafts: {}, newBlocks: {}, deleted: {}, order: {} },
      schemaOf: () => undefined,
      applyBlocks: vi.fn(),
      setNotice: vi.fn(),
    } as unknown as StudioModel;
    const onClose = vi.fn();
    render(
      <HistoryDrawer
        target={{ id: "b1", title: "Engineer" }}
        onClose={onClose}
        studio={studio}
        getToken={getToken}
      />,
    );
    expect(await screen.findByText("Version 3")).toBeInTheDocument();
    expect(screen.getByText("Version 2")).toBeInTheDocument();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Restore to draft" })[1],
    );
    await waitFor(() =>
      expect(api.restore).toHaveBeenCalledWith("tok", "b1", 2),
    );
    expect(studio.applyBlocks).toHaveBeenCalledWith([restored]);
    expect(onClose).toHaveBeenCalled();
  });
});

describe("ReleasesDrawer rollback", () => {
  const release = (id: number, status: string) => ({
    id,
    status,
    note: null,
    createdBy: null,
    createdAt: "2026-01-09T00:00:00Z",
    finishedAt: null,
    runUrl: null,
  });
  const releases = [release(9, "live"), release(8, "superseded")] as never;
  beforeEach(() => vi.resetAllMocks());

  it("offers no rollback to someone who cannot publish", () => {
    render(
      <ReleasesDrawer
        open
        onOpenChange={() => {}}
        releases={releases}
        canPublish={false}
        getToken={getToken}
        onDone={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: /Roll back/ })).toBeNull();
  });

  it("asks for confirmation, then rolls back to the chosen release", async () => {
    api.rollback.mockResolvedValue({});
    const onDone = vi.fn();
    render(
      <ReleasesDrawer
        open
        onOpenChange={() => {}}
        releases={releases}
        canPublish
        getToken={getToken}
        onDone={onDone}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Roll back to this" }));
    expect(api.rollback).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm roll back to #8" }),
    );
    await waitFor(() => expect(api.rollback).toHaveBeenCalledWith("tok", 8));
    expect(onDone).toHaveBeenCalled();
  });

  it("shows an error and stays open when the rollback fails", async () => {
    api.rollback.mockRejectedValue(new Error("nope"));
    const onDone = vi.fn();
    render(
      <ReleasesDrawer
        open
        onOpenChange={() => {}}
        releases={releases}
        canPublish
        getToken={getToken}
        onDone={onDone}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Roll back to this" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm roll back to #8" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("nope");
    expect(onDone).not.toHaveBeenCalled();
  });
});
