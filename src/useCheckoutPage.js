import { useState, useLayoutEffect, useRef } from "react";

// The reader stays mounted so its position, unsaved photos and edits survive a
// trip to checkout. A native modal must leave the top layer while it is hidden.
export function usePreviewDialog(ref, suspended) {
  useLayoutEffect(() => {
    if (suspended) return;
    const el = ref.current;
    const overflow = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = overflow;
    };
  }, [ref, suspended]);
}

export function useCheckoutPage() {
  const [order, setOrder] = useState(null);
  const origin = useRef(null);
  function checkout(details) {
    origin.current = { trigger: document.activeElement, top: window.scrollY };
    // Only route information belongs in history. Never store a child or a photo.
    history.pushState(null, "", "#checkout");
    setOrder(details);
  }
  useLayoutEffect(() => {
    let restore;
    if (!order && origin.current) {
      const { trigger, top } = origin.current;
      // A browser can move focus to the destination fragment after popstate.
      restore = requestAnimationFrame(() => {
        window.scrollTo({ top, behavior: "instant" });
        trigger?.focus({ preventScroll: true });
      });
      origin.current = null;
    }
    function navigate() {
      if (location.hash !== "#checkout") setOrder(null);
      else if (!order) history.replaceState(null, "", "#presente");
    }
    navigate();
    window.addEventListener("popstate", navigate);
    return () => {
      cancelAnimationFrame(restore);
      window.removeEventListener("popstate", navigate);
    };
  }, [order]);

  return { order, checkout, closeCheckout: () => history.back() };
}
