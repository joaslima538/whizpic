import React from "react";
import { MessageCircleHeart, PenLine, ArrowRight, Stars } from "lucide-react";

const prompts = [
  [
    "Onde a aventura começa?",
    "Um lugar real ou um mundo de faz de conta",
    "Na casa da avó",
    "Num planeta de doces",
    "No fundo do mar",
  ],
  [
    "O que a criança mais quer conseguir?",
    "Um desejo, uma missão ou um pequeno sonho",
    "Fazer um amigo",
    "Achar um tesouro",
    "Voltar para casa",
  ],
  [
    "E o que atrapalha esse plano?",
    "Um obstáculo dá emoção à história",
    "O mapa desaparece",
    "Chega uma tempestade",
    "Dá um frio na barriga",
  ],
  [
    "Que detalhe só a família conhece pode ajudar?",
    "Um brinquedo, um talento ou uma frase especial",
    "O abraço do ursinho",
    "Uma cantiga da vovó",
    "O talento para desenhar",
  ],
];
export const emptyGuide = () => ({
  answers: ["", "", "", ""],
  step: 0,
  active: false,
});
export function WhizGuide({ guide, set, idea, write, name }) {
  const { step, answers, active } = guide;
  const [question, hint, ...chips] = prompts[step];
  const answer = answers[step];
  function change(patch) {
    set({ ...guide, ...patch });
  }
  function respond(value) {
    change({ answers: answers.map((a, i) => (i === step ? value : a)) });
  }
  function next() {
    if (step < 3) return change({ step: step + 1 });
    const text = ["Lugar", "Missão", "Obstáculo", "Detalhe da família"]
      .map((key, i) => key + " — " + answers[i].trim())
      .join(". ");
    write(text);
    change({ active: false });
  }
  return (
    <>
      <div className="whizChoice">
        <button
          type="button"
          aria-pressed={!active}
          onClick={() => change({ active: false })}
        >
          <PenLine size={16} /> Escrever
        </button>
        <button
          type="button"
          aria-pressed={active}
          onClick={() => change({ active: true })}
        >
          <MessageCircleHeart size={17} /> Conversar com a Whiz
        </button>
      </div>
      {active ? (
        <section className="whizChat" aria-label="Conversa com a Whiz">
          <div className="whizLine">
            <span aria-hidden="true">★</span>
            <b>Whiz</b>
            <small>Pergunta {step + 1} de 4</small>
          </div>
          <div key={step} className="whizBubble" aria-live="polite">
            {step > 0 && <p>{answers[step - 1]}</p>}
            <label>
              {step === 1 && name.trim()
                ? "E qual é o grande sonho de " + name.trim() + "?"
                : question}
              <input
                value={answer}
                maxLength={250}
                placeholder={hint}
                onChange={(e) => respond(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (answer.trim()) next();
                  }
                }}
              />
            </label>
            <div className="whizChips">
              {chips.map((a) => (
                <button key={a} type="button" onClick={() => respond(a)}>
                  {a}
                </button>
              ))}
            </div>
          </div>
          <div className="whizLine">
            {step > 0 && (
              <button
                className="text"
                type="button"
                onClick={() => change({ step: step - 1 })}
              >
                Voltar
              </button>
            )}
            <button
              className="primary"
              type="button"
              disabled={!answer.trim()}
              onClick={next}
            >
              {step === 3 ? (
                <>
                  {idea ? "Substituir meu relato" : "Montar meu relato"}{" "}
                  <Stars size={16} />
                </>
              ) : (
                <>
                  Continuar <ArrowRight size={16} />
                </>
              )}
            </button>
          </div>
          <small>
            As respostas ficam com você até autorizar o salvamento. No fim,
            revise o relato antes de criar.
          </small>
        </section>
      ) : (
        <label>
          Qual aventura vocês imaginaram?
          <textarea
            required
            minLength={10}
            maxLength={1200}
            value={idea}
            onChange={(e) => write(e.target.value)}
            placeholder="Ex. Sofia e o irmão descobrem um mapa escondido na casa da avó…"
          />
        </label>
      )}
    </>
  );
}
