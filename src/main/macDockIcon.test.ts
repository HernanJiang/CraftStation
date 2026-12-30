import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolve } from "node:path";
import sharp from "sharp";

const electronMock = vi.hoisted(() => {
  const image = { isEmpty: vi.fn<() => boolean>(() => false) };
  return {
    app: {
      isPackaged: true,
      dock: { setIcon: vi.fn<(image: unknown) => void>() },
    },
    image,
    createFromPath: vi.fn<(path: string) => typeof image>(),
  };
});

vi.mock("electron", () => ({
  app: electronMock.app,
  nativeImage: { createFromPath: electronMock.createFromPath },
}));

import { refreshMacDockIcon } from "./macDockIcon";

const describeMac = process.platform === "darwin" ? describe : describe.skip;

describeMac("refreshMacDockIcon", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    electronMock.app.isPackaged = true;
    electronMock.image.isEmpty.mockReturnValue(false);
    electronMock.createFromPath.mockReturnValue(electronMock.image);
  });

  it("sets the packaged macOS Dock icon from app resources", () => {
    refreshMacDockIcon("darwin", "/Applications/CraftStation.app/Contents/Resources");

    expect(electronMock.createFromPath).toHaveBeenCalledWith(
      expect.stringMatching(/[\\/]app-icon\.png$/u),
    );
    expect(electronMock.app.dock.setIcon).toHaveBeenCalledWith(electronMock.image);
  });

  it("does nothing outside packaged macOS apps", () => {
    refreshMacDockIcon("win32", "/resources");
    electronMock.app.isPackaged = false;
    refreshMacDockIcon("darwin", "/resources");

    expect(electronMock.createFromPath).not.toHaveBeenCalled();
    expect(electronMock.app.dock.setIcon).not.toHaveBeenCalled();
  });

  it("does not set an empty image", () => {
    electronMock.image.isEmpty.mockReturnValue(true);

    refreshMacDockIcon("darwin", "/resources");

    expect(electronMock.app.dock.setIcon).not.toHaveBeenCalled();
  });

  it.each(["icon", "icon-nightly"])("centers %s within the macOS safe area", async (name) => {
    const { data, info } = await sharp(resolve(`build/${name}-mac.png`))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let minX = info.width;
    let minY = info.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < info.height; y += 1) {
      for (let x = 0; x < info.width; x += 1) {
        if (data[(y * info.width + x) * 4 + 3] === 0) continue;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }

    expect(info).toMatchObject({ width: 1024, height: 1024 });
    // The trimmed workbench artwork is slightly taller than it is wide.
    // Keep its aspect ratio and allow a one-pixel rounding difference between opposite margins.
    const width = maxX - minX + 1;
    const height = maxY - minY + 1;
    expect(Math.max(width, height)).toBe(824);
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(800);
    expect(Math.abs(minX - (info.width - 1 - maxX))).toBeLessThanOrEqual(1);
    expect(Math.abs(minY - (info.height - 1 - maxY))).toBeLessThanOrEqual(1);
  });
});
