import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Gift,
  Crop,
  Download,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import ZoomButton from "./ZoomButton";
import { artStyles } from "../assets/piloto/styles";
import { platformAPI } from "../assets/piloto/studio";
import "./photo.css";

const ids = artStyles.map((style) => style.id);

function frame(bitmap, crop) {
  if (!crop) return [0, 0, bitmap.width, bitmap.height];
  const side = Math.max(256, Math.min(bitmap.width, bitmap.height) / crop.zoom);
  const start = (size, center) =>
    Math.max(0, Math.min(size - side, center * size - side / 2));
  return [
    start(bitmap.width, crop.x),
    start(bitmap.height, crop.y),
    side,
    side,
  ];
}

// Re-read the original so an optional crop never uses a compressed thumbnail.
async function preparePhoto(file, crop) {
  if (
    !["image/png", "image/webp", "image/jpeg"].includes(file.type) ||
    file.size > 15 * 1024 * 1024
  )
    throw new Error("Escolha um arquivo JPG, PNG ou WebP de até 15 MB.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap)
    throw new Error("Não conseguimos abrir essa imagem. Escolha outra foto.");
  try {
    const [x, y, width, height] = frame(bitmap, crop);
    if (Math.min(bitmap.width, bitmap.height) < 256)
      throw new Error(
        "Essa foto é pequena demais. Escolha outra com pelo menos 256 pixels de cada lado.",
      );
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    for (const limit of [1800, 1440, 1080, 800]) {
      const scale = Math.min(1, limit / Math.max(width, height));
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(
        bitmap,
        x,
        y,
        width,
        height,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const jpeg = canvas.toDataURL("image/jpeg", 0.94);
      if (jpeg.startsWith("data:image/jpeg;base64,") && jpeg.length <= 1550000)
        return jpeg;
    }
    throw new Error("Não conseguimos preparar esta foto. Escolha outra.");
  } finally {
    bitmap.close();
  }
}

function CropPhoto({ file, save, cancel }) {
  const canvas = useRef();
  const drag = useRef(null);
  const [bitmap, load] = useState(null);
  const [error, fail] = useState("");
  const [crop, setCrop] = useState({ x: 0.5, y: 0.5, zoom: 1 });
  useEffect(() => {
    let active = true,
      source;
    createImageBitmap(file)
      .then((image) => {
        if (!active) return image.close();
        source = image;
        load(image);
      })
      .catch(() => fail("Não conseguimos abrir essa foto."));
    return () => {
      active = false;
      source?.close();
    };
  }, [file]);
  useEffect(() => {
    if (!bitmap) return;
    const ctx = canvas.current.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 640, 640);
    ctx.drawImage(bitmap, ...frame(bitmap, crop), 0, 0, 640, 640);
  }, [bitmap, crop]);
  function pan(dx, dy) {
    if (!bitmap) return;
    setCrop((current) => {
      const [left, top, side] = frame(bitmap, current);
      return {
        ...current,
        x: (left + side * (0.5 - dx)) / bitmap.width,
        y: (top + side * (0.5 - dy)) / bitmap.height,
      };
    });
  }
  async function apply() {
    try {
      save(await preparePhoto(file, crop));
    } catch {
      fail("Não conseguimos recortar essa foto.");
    }
  }
  const max = bitmap
    ? Math.min(4, Math.min(bitmap.width, bitmap.height) / 256)
    : 1;
  return (
    <>
      <p>
        Arraste a foto para centralizar o rosto. Inclua o cabelo e o queixo.
      </p>
      <canvas
        width={640}
        height={640}
        ref={canvas}
        tabIndex={0}
        aria-label="Posicionar foto com as setas do teclado"
        onPointerDown={(e) => {
          canvas.current.setPointerCapture(e.pointerId);
          drag.current = [e.clientX, e.clientY];
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          pan(
            (e.clientX - drag.current[0]) / canvas.current.clientWidth,
            (e.clientY - drag.current[1]) / canvas.current.clientHeight,
          );
          drag.current = [e.clientX, e.clientY];
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onKeyDown={(e) => {
          const delta = {
            ArrowUp: [0, -0.04],
            ArrowDown: [0, 0.04],
            ArrowLeft: [-0.04, 0],
            ArrowRight: [0.04, 0],
          }[e.key];
          if (delta) {
            e.preventDefault();
            pan(...delta);
          }
        }}
      />
      <label className="photoZoom">
        Zoom
        <input
          type="range"
          min="1"
          step=".02"
          max={max}
          disabled={max === 1}
          value={crop.zoom}
          onChange={(e) => setCrop({ ...crop, zoom: Number(e.target.value) })}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="photoTools">
        <button onClick={cancel}>Voltar</button>
        <button className="primary" disabled={!bitmap} onClick={apply}>
          Usar recorte
        </button>
      </div>
    </>
  );
}

async function generate(photo, styles, consent, signal, onResult) {
  await platformAPI("pilot/status", { signal });
  const { id } = await platformAPI("pilot/preview", {
    method: "POST",
    body: JSON.stringify({ photo, styles, consent }),
    signal,
  });
  const job = "pilot/jobs/" + id;
  const seen = new URLSearchParams();
  let failures = 0;
  try {
    while (!signal.aborted) {
      let response;
      try {
        response = await platformAPI(job + "?" + seen, { signal });
        failures = 0;
      } catch (error) {
        if (signal.aborted || error.status || ++failures > 3) throw error;
      }
      if (response) {
        for (const style of Object.keys(response.preview))
          seen.append("seen", style);
        onResult(response.preview);
        if (response.state === "done") return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1800));
    }
  } finally {
    await platformAPI(job, {
      method: "DELETE",
      keepalive: true,
      signal: AbortSignal.timeout(8000),
    }).catch(() => {});
  }
}

function Results({ results, photo, busy, retry, checkout, style, select }) {
  const [original, compare] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const current = results[style];
  const label = artStyles.find((s) => s.id === style).label;
  const ready = ids.filter((id) => results[id]?.image).length;
  return (
    <>
      <div className="photoResult" data-zoomed={zoomed}>
        {original || current?.image ? (
          <img
            src={original ? photo : current.image}
            alt={original ? "Foto original" : "Prévia " + label}
          />
        ) : current?.error ? (
          <div className="photoIssue">
            <p>{current.error}</p>
            <button
              className="plain"
              disabled={busy}
              onClick={() => retry(style)}
            >
              <RefreshCw size={16} />
              Tentar {label} de novo
            </button>
          </div>
        ) : (
          <div className="photoWaiting">
            <LoaderCircle className="turn" size={40} />
            <strong>Ilustrando em {label}…</strong>
            <p>Pode levar alguns minutos.</p>
          </div>
        )}
        {(original || current?.image) && (
          <ZoomButton zoomed={zoomed} setZoomed={setZoomed} />
        )}
        <button
          className="sourcePhoto"
          aria-pressed={original}
          onClick={() => compare(!original)}
        >
          <img src={photo} alt="" />
          {original ? "Ver prévia" : "Ver foto"}
        </button>
      </div>
      <div className="photoStyles" role="group" aria-label="Suas prévias">
        {artStyles.map(({ id, label }) => (
          <button
            key={id}
            aria-pressed={style === id}
            onClick={() => {
              select(id);
              compare(false);
            }}
          >
            {results[id]?.image ? (
              <img alt="" src={results[id].image} />
            ) : results[id]?.error ? (
              <RefreshCw size={18} />
            ) : (
              <LoaderCircle className="turn" size={18} />
            )}
            {label}
          </button>
        ))}
      </div>
      <p className="photoStatus" role="status">
        {ready} de {ids.length} prévias prontas.{" "}
        {busy
          ? "Mantenha a página aberta."
          : "Baixe suas favoritas antes de fechar."}
      </p>
      {current?.image && !original && (
        <div className="portraitActions">
          <a
            className="primary"
            download={"whizpic-" + style + ".jpg"}
            href={current.image}
          >
            <Download size={19} />
            Baixar {label}
          </a>
          <button
            className="simulate"
            onClick={() =>
              checkout({
                cover: current.image,
                style: label,
                title: "O dragão das nuvens",
              })
            }
          >
            <Gift size={18} />
            Simular pedido
          </button>
        </div>
      )}
    </>
  );
}

export default function PhotoPreview({
  file,
  close,
  pick,
  checkout,
  style,
  select,
}) {
  const dialog = useRef();
  const request = useRef();
  const [photo, setPhoto] = useState("");
  const [cropping, crop] = useState(false);
  const [consent, authorize] = useState(false);
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");

  useEffect(() => {
    const el = dialog.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el.showModal();
    let active = true;
    preparePhoto(file).then(
      (image) => {
        if (active) setPhoto(image);
      },
      (err) => {
        if (active) report(err.message);
      },
    );
    return () => {
      active = false;
      request.current?.abort();
      el.close();
      document.body.style.overflow = overflow;
    };
  }, [file]);
  async function start(styles) {
    if (!photo || !consent || busy) return;
    report("");
    setBusy(true);
    const control = new AbortController();
    request.current = control;
    const accumulated = { ...results };
    styles.forEach((id) => delete accumulated[id]);
    setResults({ ...accumulated });
    try {
      await generate(photo, styles, consent, control.signal, (patch) => {
        Object.assign(accumulated, patch);
        setResults({ ...accumulated });
      });
    } catch (err) {
      if (control.signal.aborted) return;
      const message =
        err.status === 503
          ? "A geração com IA está indisponível agora. Tente novamente mais tarde."
          : err.status
            ? err.message
            : "A conexão foi interrompida. Confira a internet e tente novamente.";
      if (!Object.keys(accumulated).length) {
        setResults(null);
        report(message);
      } else {
        for (const id of styles) accumulated[id] ??= { error: message };
        setResults({ ...accumulated });
      }
    } finally {
      if (!control.signal.aborted) setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="studio photoDialog"
      onCancel={close}
      aria-labelledby="photoTitle"
    >
      <div className="inside">
        <div className="modalbar">
          <span />
          <b>
            <Sparkles size={15} /> Prévia com IA
          </b>
          <button
            className="round"
            aria-label="Fechar e apagar prévias"
            onClick={close}
          >
            <X size={20} />
          </button>
        </div>
        <h2 id="photoTitle">
          {cropping
            ? "Ajuste o enquadramento"
            : results
              ? "Uma foto, dois estilos"
              : "Vamos criar as prévias?"}
        </h2>
        {cropping ? (
          <CropPhoto
            file={file}
            cancel={() => crop(false)}
            save={(image) => {
              setPhoto(image);
              authorize(false);
              report("");
              crop(false);
            }}
          />
        ) : results ? (
          <Results
            style={style}
            select={select}
            checkout={checkout}
            photo={photo}
            results={results}
            busy={busy}
            retry={(id) => start([id])}
          />
        ) : (
          <>
            {photo ? (
              <>
                <div className="photoCheck">
                  <img src={photo} alt="Foto selecionada" />
                  <div>
                    <strong>Para um rosto bem parecido</strong>
                    <p>
                      Use uma foto de frente, com boa luz, sem filtros e com
                      apenas uma criança. Deixe o rosto e o cabelo visíveis.
                    </p>
                    <button className="framePhoto" onClick={() => crop(true)}>
                      <Crop size={16} />
                      Enquadrar rosto
                    </button>
                  </div>
                </div>
                <div className="photoSamples">
                  {artStyles.map(({ id, label }) => (
                    <span key={id}>
                      <img src={"/assets/piloto/face-" + id + ".webp"} alt="" />
                      {label}
                    </span>
                  ))}
                </div>
                <p className="photoStatus">
                  Exemplos de estilo. A semelhança pode variar.
                </p>
                <label className="permission">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => authorize(e.target.checked)}
                  />
                  <span>
                    Sou responsável pela criança ou tenho autorização do
                    responsável. Autorizo o envio da foto à OpenAI para criar as
                    duas prévias.
                  </span>
                </label>
              </>
            ) : (
              !error && <p role="status">Preparando foto…</p>
            )}
            {error && <p role="alert">{error}</p>}
            {photo && (
              <button
                disabled={!consent}
                onClick={() => start(ids)}
                className="primary"
              >
                <Sparkles size={19} />
                Gerar {ids.length} prévias
              </button>
            )}
          </>
        )}
        <div className="photoTools">
          {!busy && !cropping && (
            <button className="plain" onClick={pick}>
              <Camera size={17} />
              {photo ? "Trocar foto" : "Escolher outra foto"}
            </button>
          )}
          {results && (
            <button className="plain" onClick={close}>
              {busy ? "Cancelar e fechar" : "Apagar e fechar"}
            </button>
          )}
        </div>
        <p className="photoPrivacy">
          <ShieldCheck size={16} /> A prévia é temporária e não vai para a
          biblioteca.
        </p>
      </div>
    </dialog>
  );
}
