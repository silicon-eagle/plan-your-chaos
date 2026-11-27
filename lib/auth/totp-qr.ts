import "server-only";

import QRCode from "qrcode";

export function createTotpQrDataUrl(uri: string): Promise<string> {
  return QRCode.toDataURL(uri, {
    margin: 0,
    width: 200,
    color: { dark: "#1A1026", light: "#D8C7FF" },
  });
}
