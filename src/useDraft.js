import { useEffect, useRef, useState } from "react";
import { platformAPI } from "../assets/piloto/studio";

// Serialize saves and let the generation wait for any accepted write. Revision
// checks on the server keep an older tab from replacing a newer draft.
export default function useDraft(initial, payload, enabled) {
  const ref = useRef({ id: initial.id, revision: initial.revision });
  const [message, notify] = useState("");
  const running = useRef(Promise.resolve());
  const timer = useRef();
  const json = enabled ? JSON.stringify(payload) : "";
  useEffect(() => {
    if (!json) {
      notify("");
      return;
    }
    let current = true;
    notify("Salvando rascunho…");
    timer.current = setTimeout(() => {
      running.current = running.current.then(async () => {
        if (!current) return;
        try {
          const data = await platformAPI("family/draft", {
            method: "POST",
            body: JSON.stringify({ ...JSON.parse(json), ...ref.current }),
          });
          ref.current = data;
          if (current) notify("Rascunho salvo em Meus livros");
        } catch (e) {
          if (current)
            notify(
              e.status
                ? e.message
                : "Sem conexão. O rascunho ainda não foi salvo.",
            );
        }
      });
    }, 450);
    return () => {
      current = false;
      clearTimeout(timer.current);
    };
  }, [json]);
  async function beforeSubmit() {
    clearTimeout(timer.current);
    await running.current;
    return ref.current;
  }
  return { ref, message, beforeSubmit };
}
