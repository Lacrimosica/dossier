import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/toast";
import type { ProfilePhoto } from "@/lib/photo";
import { CutoutError, removeBackground, type CutoutProgress } from "@/lib/photo-cutout";

import { removePhoto, saveCutout, savePhoto, setPhotoOnResumes } from "./actions";
import { PhotoField } from "./photo-field";

vi.mock("./actions", () => ({
  savePhoto: vi.fn(async () => ({ ok: true, data: null })),
  removePhoto: vi.fn(async () => ({ ok: true, data: null })),
  setPhotoOnResumes: vi.fn(async () => ({ ok: true, data: null })),
  saveCutout: vi.fn(async () => ({ ok: true, data: null })),
}));
// The real remover needs WebAssembly and a 44 MB model; e2e runs it.
vi.mock("@/lib/photo-cutout", async (original) => ({ ...(await original<typeof import("@/lib/photo-cutout")>()), removeBackground: vi.fn() }));
vi.mock("@/components/toast", () => ({ toast: vi.fn() }));

const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const webp = "data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==";

/** Makes the next removeBackground() call wait, reporting progress, until it's settled by hand. */
function controlledCutout() {
  const control = {} as { progress: (progress: CutoutProgress) => void; resolve: (url: string) => void; reject: (error: unknown) => void };
  vi.mocked(removeBackground).mockImplementationOnce(
    (_src, onProgress) =>
      new Promise<string>((resolve, reject) => Object.assign(control, { progress: onProgress!, resolve, reject })),
  );
  return control;
}

let latest: ProfilePhoto | null;
function Harness({ initial }: { initial: ProfilePhoto | null }) {
  const [photo, setPhoto] = useState(initial);
  useEffect(() => {
    latest = photo;
  });
  return <PhotoField photo={photo} onChange={setPhoto} />;
}

describe("PhotoField (#224)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("offers to add a photo, for resumes only", () => {
    render(<Harness initial={null} />);
    expect(screen.getByRole("button", { name: "Add a photo" })).toBeInTheDocument();
    expect(screen.getByText(/never sent to the AI/)).toBeInTheDocument();
    expect(screen.getByLabelText("Photo file")).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
    expect(screen.queryByRole("button", { name: "Remove" })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("shows the photo, and keeps it off resumes and on again", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ src: png, onResumes: true, cutout: null }} />);
    expect(screen.getByRole("img", { name: "Your photo" })).toHaveAttribute("src", png);
    expect(screen.getByRole("button", { name: "Change photo" })).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Show on resumes" }));
    expect(setPhotoOnResumes).toHaveBeenCalledWith({ onResumes: false });
    expect(latest).toEqual({ src: png, onResumes: false, cutout: null });
  });

  it("removes it with Undo, which puts it back as it was", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ src: png, onResumes: false, cutout: null }} />);
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(removePhoto).toHaveBeenCalled();
    expect(latest).toBeNull();
    expect(screen.getByRole("button", { name: "Add a photo" })).toBeInTheDocument();

    const [message, options] = vi.mocked(toast).mock.calls[0];
    expect(message).toBe("Removed your photo.");
    await options!.action!.onClick();
    expect(savePhoto).toHaveBeenCalledWith({ src: png, onResumes: false, cutout: null });
    expect(await screen.findByRole("img", { name: "Your photo" })).toBeInTheDocument();
  });

  it("puts the photo back when removing fails", async () => {
    vi.mocked(removePhoto).mockResolvedValueOnce({ ok: false, error: "Something went wrong." });
    const user = userEvent.setup();
    render(<Harness initial={{ src: png, onResumes: true, cutout: null }} />);
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(toast).toHaveBeenCalledWith("Something went wrong.");
    expect(latest).toEqual({ src: png, onResumes: true, cutout: null });
  });

  describe("removing the background (photo-background spec)", () => {
    it("shows progress, then the cutout beside the original, and keeps it", async () => {
      const cut = controlledCutout();
      const user = userEvent.setup();
      render(<Harness initial={{ src: png, onResumes: true, cutout: null }} />);
      await user.click(screen.getByRole("button", { name: "Remove background" }));
      const dialog = screen.getByRole("dialog", { name: "Remove the background" });
      expect(removeBackground).toHaveBeenCalledWith(png, expect.any(Function), expect.any(AbortSignal));
      expect(dialog).toHaveTextContent(/isn't sent anywhere/);
      act(() => cut.progress({ stage: "download", done: 0.34 }));
      expect(screen.getByRole("status")).toHaveTextContent("Getting the background remover ready… 34%");
      act(() => cut.progress({ stage: "cutting" }));
      expect(screen.getByRole("status")).toHaveTextContent("Removing the background…");
      expect(screen.getByRole("button", { name: "Keep cutout" })).toBeDisabled();

      await act(async () => cut.resolve(webp));
      expect(screen.getByRole("img", { name: "Your photo as it is" })).toHaveAttribute("src", png);
      expect(screen.getByRole("img", { name: "Your photo without its background" })).toHaveAttribute("src", webp);
      await user.click(screen.getByRole("button", { name: "Keep cutout" }));
      expect(saveCutout).toHaveBeenCalledWith({ src: webp });
      expect(latest).toEqual({ src: png, onResumes: true, cutout: webp });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("img", { name: "Your photo, without its background" })).toHaveAttribute("src", webp);
      expect(screen.getByRole("button", { name: "Use original" })).toBeInTheDocument();
    });

    it("stops the remover on Cancel, and ignores anything it still gives", async () => {
      const cut = controlledCutout();
      const user = userEvent.setup();
      render(<Harness initial={{ src: png, onResumes: true, cutout: null }} />);
      await user.click(screen.getByRole("button", { name: "Remove background" }));
      const signal = vi.mocked(removeBackground).mock.calls[0][2]!;
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      expect(signal.aborted).toBe(true);
      await act(async () => cut.resolve(webp));
      expect(saveCutout).not.toHaveBeenCalled();
      expect(latest?.cutout).toBeNull();
    });

    it("says why when there's no cutout", async () => {
      const cut = controlledCutout();
      const user = userEvent.setup();
      render(<Harness initial={{ src: png, onResumes: true, cutout: null }} />);
      await user.click(screen.getByRole("button", { name: "Remove background" }));
      await act(async () => cut.reject(new CutoutError("too-big")));
      expect(screen.getByRole("status")).toHaveTextContent("The cutout came out too big to keep. Try a crop with less around you.");
      expect(screen.getByRole("button", { name: "Keep cutout" })).toBeDisabled();
    });

    it("goes back to the original with Undo", async () => {
      const user = userEvent.setup();
      render(<Harness initial={{ src: png, onResumes: true, cutout: webp }} />);
      await user.click(screen.getByRole("button", { name: "Use original" }));
      expect(saveCutout).toHaveBeenCalledWith({ src: null });
      expect(latest).toEqual({ src: png, onResumes: true, cutout: null });
      expect(screen.getByRole("img", { name: "Your photo" })).toHaveAttribute("src", png);

      const [message, options] = vi.mocked(toast).mock.calls[0];
      expect(message).toBe("Resumes show your original photo again.");
      await act(async () => options!.action!.onClick());
      expect(saveCutout).toHaveBeenLastCalledWith({ src: webp });
      expect(latest?.cutout).toBe(webp);
    });

    it("puts the cutout back too when removing the photo is undone", async () => {
      const user = userEvent.setup();
      render(<Harness initial={{ src: png, onResumes: true, cutout: webp }} />);
      await user.click(screen.getByRole("button", { name: "Remove" }));
      const [, options] = vi.mocked(toast).mock.calls[0];
      await act(async () => options!.action!.onClick());
      expect(savePhoto).toHaveBeenCalledWith({ src: png, onResumes: true, cutout: webp });
    });
  });
});
