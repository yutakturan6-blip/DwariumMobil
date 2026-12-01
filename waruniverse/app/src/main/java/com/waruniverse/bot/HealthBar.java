package com.waruniverse.bot;

/** Reads the fraction of a horizontal health bar using a calibrated image region.
 * Returns -1 when the image is unavailable or the bar cannot be distinguished.
 */
public final class HealthBar {
  private HealthBar() {}
  public static float estimate(android.graphics.Bitmap frame, int left, int top, int right, int bottom) {
    if (frame == null || left < 0 || top < 0 || right > frame.getWidth()
        || bottom > frame.getHeight() || right <= left || bottom <= top) return -1;
    int width = right - left, height = bottom - top;
    int[] pixels = new int[width * height];
    frame.getPixels(pixels, 0, width, left, top, width, height);
    int first = -1, last = -1, count = 0;
    for (int x = 0; x < width; x++) {
      int green = 0;
      for (int y = 0; y < height; y++) {
        int c = pixels[y * width + x];
        int r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
        if (g > 70 && g > r * 1.25f && g > b * 1.05f) green++;
      }
      if (green >= Math.max(1, height / 4)) {
        if (first < 0) first = x;
        last = x;
        count++;
      }
    }
    if (first < 0 || count < 2 || count < (last - first + 1) / 2) return -1;
    return Math.min(1f, (last + 1f) / width);
  }
}
