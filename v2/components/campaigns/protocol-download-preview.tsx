"use client";

import { useState } from "react";
import { protocolEditions } from "@/lib/campaigns/protocol-editions";
import { C6PurchaseModal } from "../product-detail/c6-purchase-modal";
import styles from "./protocol-product.module.css";

export function ProtocolDownloadPreview() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button type="button" className={styles.metalButton} onClick={() => setOpen(true)}>
        $0.00 · PREVIEW DIRECT DOWNLOAD <span aria-hidden="true">↗</span>
      </button>
      <C6PurchaseModal
        state={open ? "ready" : null}
        productName={protocolEditions.free.name}
        downloadUrl="/api/preview/protocol-starter-pack"
        checking={false}
        allowEscape
        preview
        onCheckAgain={close}
        onDone={close}
      />
    </>
  );
}
