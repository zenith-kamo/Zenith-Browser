import type { NativeCertificate } from '@/native/zenith-webview';

/** Connection details shown on the security panel, flattened from the native payload. */
export type CertificateInfo = {
  host: string;
  secure: boolean;
  trusted: boolean;
  subject: string;
  issuer: string;
  tlsVersion: string;
  cipher: string;
  validFrom: string;
  validTo: string;
  error?: string;
};

export function toCertificateInfo(native: NativeCertificate): CertificateInfo {
  return {
    host: native.host,
    secure: native.secure,
    trusted: native.trusted,
    subject: native.subject,
    issuer: native.issuer,
    tlsVersion: native.tlsVersion,
    cipher: native.cipher,
    validFrom: native.validFrom,
    validTo: native.validTo,
    error: native.error,
  };
}
