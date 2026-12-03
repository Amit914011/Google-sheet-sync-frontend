import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";

interface TokenModalProps {
  /** The one-time plaintext token. The modal is closed when this is null. */
  token: string | null;
  title: string;
  warning?: string;
  onClose: () => void;
}

/**
 * Shows a one-time integration token. The backend stores only a hash, so the
 * token cannot be retrieved again once this dialog is closed.
 */
export function TokenModal({ token, title, warning, onClose }: TokenModalProps) {
  const { success, error } = useToast();
  const [copying, setCopying] = useState(false);

  const copy = async () => {
    if (!token) return;
    setCopying(true);
    try {
      await navigator.clipboard.writeText(token);
      success("Token copied to clipboard");
    } catch {
      error("Copy failed", "Clipboard access was blocked. Select and copy the token manually.");
    } finally {
      setCopying(false);
    }
  };

  return (
    <Modal isOpen={token !== null} onClose={onClose} title={title}>
      <p className="mb-3 text-sm text-gray-700">
        {warning ?? "Store this token securely. It is shown only once and cannot be retrieved again."}
      </p>
      <code className="block break-all rounded-md border border-gray-200 bg-gray-50 p-3 text-sm text-gray-900 select-all">
        {token}
      </code>
      <div className="mt-4 flex justify-end gap-3">
        <Button variant="outline" onClick={() => void copy()} disabled={copying}>
          {copying ? "Copying..." : "Copy token"}
        </Button>
        <Button onClick={onClose}>I have saved it</Button>
      </div>
    </Modal>
  );
}
