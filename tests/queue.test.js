import { test } from "node:test";
import assert from "node:assert/strict";
import { criarFila, esperaEntreTentativas } from "../src/queue.js";

function relogio() {
  let instante = 0;
  return { agora: () => instante, avancar: (ms) => { instante += ms; } };
}

test("publicar e receber entrega a mensagem uma vez", () => {
  const fila = criarFila();
  fila.publicar({ pedido: 42 });
  const recebida = fila.receber();
  assert.equal(recebida.corpo.pedido, 42);
  assert.equal(recebida.entregas, 1);
  assert.equal(fila.receber(), null);
});

test("confirmar remove a mensagem de vez", () => {
  const fila = criarFila();
  fila.publicar("a");
  const { recibo } = fila.receber();
  assert.equal(fila.confirmar(recibo), true);
  assert.equal(fila.tamanho().aguardando, 0);
  assert.equal(fila.confirmar(recibo), false);
});

test("sem confirmação, a mensagem volta depois do tempo de visibilidade", () => {
  const r = relogio();
  const fila = criarFila({ tempoVisibilidadeMs: 1_000, agora: r.agora });
  fila.publicar("a");
  fila.receber();
  assert.equal(fila.receber(), null);
  r.avancar(1_001);
  const deNovo = fila.receber();
  assert.equal(deNovo.corpo, "a");
  assert.equal(deNovo.entregas, 2);
  assert.equal(fila.estatisticas().reentregues, 1);
});

test("recibo antigo não confirma depois de uma nova entrega", () => {
  const r = relogio();
  const fila = criarFila({ tempoVisibilidadeMs: 1_000, agora: r.agora });
  fila.publicar("a");
  const primeira = fila.receber();
  r.avancar(1_001);
  const segunda = fila.receber();
  assert.equal(fila.confirmar(primeira.recibo), false);
  assert.equal(fila.confirmar(segunda.recibo), true);
});

test("depois do máximo de entregas, a mensagem vai para a fila de mortas", () => {
  const r = relogio();
  const fila = criarFila({ tempoVisibilidadeMs: 100, maxEntregas: 2, agora: r.agora });
  fila.publicar("venenosa");
  fila.receber();
  r.avancar(101);
  fila.receber();
  r.avancar(101);
  assert.equal(fila.receber(), null);
  const mortas = fila.mortas();
  assert.equal(mortas.length, 1);
  assert.equal(mortas[0].corpo, "venenosa");
  assert.match(mortas[0].motivo, /2 entregas/);
});

test("confirmar na última entrega evita a fila de mortas", () => {
  const r = relogio();
  const fila = criarFila({ tempoVisibilidadeMs: 100, maxEntregas: 2, agora: r.agora });
  fila.publicar("a");
  fila.receber();
  r.avancar(101);
  const segunda = fila.receber();
  assert.equal(fila.confirmar(segunda.recibo), true);
  r.avancar(1_000);
  assert.equal(fila.mortas().length, 0);
});

test("chave repetida dentro da janela não entra duas vezes", () => {
  const r = relogio();
  const fila = criarFila({ janelaDedupeMs: 5_000, agora: r.agora });
  assert.equal(fila.publicar("a", { chave: "pedido-1" }).aceita, true);
  assert.equal(fila.publicar("a", { chave: "pedido-1" }).aceita, false);
  r.avancar(5_001);
  assert.equal(fila.publicar("a", { chave: "pedido-1" }).aceita, true);
  assert.equal(fila.estatisticas().duplicadas, 1);
});

test("mensagem com atraso só aparece depois do atraso", () => {
  const r = relogio();
  const fila = criarFila({ agora: r.agora });
  fila.publicar("depois", { atrasoMs: 10_000 });
  assert.equal(fila.receber(), null);
  assert.equal(fila.tamanho().agendadas, 1);
  r.avancar(10_000);
  assert.equal(fila.receber().corpo, "depois");
});

test("devolver com atraso espaça a próxima tentativa", () => {
  const r = relogio();
  const fila = criarFila({ tempoVisibilidadeMs: 60_000, agora: r.agora });
  fila.publicar("a");
  const { recibo } = fila.receber();
  assert.equal(fila.devolver(recibo, { atrasoMs: 2_000 }), true);
  assert.equal(fila.receber(), null);
  r.avancar(2_000);
  assert.equal(fila.receber().entregas, 2);
});

test("a ordem de entrega segue a ordem de publicação", () => {
  const fila = criarFila();
  fila.publicar("primeira");
  fila.publicar("segunda");
  assert.equal(fila.receber().corpo, "primeira");
  assert.equal(fila.receber().corpo, "segunda");
});

test("espera entre tentativas dobra e respeita o teto", () => {
  assert.equal(esperaEntreTentativas(1), 1_000);
  assert.equal(esperaEntreTentativas(2), 2_000);
  assert.equal(esperaEntreTentativas(3), 4_000);
  assert.equal(esperaEntreTentativas(20), 60_000);
});

test("configuração inválida é recusada na criação", () => {
  assert.throws(() => criarFila({ tempoVisibilidadeMs: 0 }));
  assert.throws(() => criarFila({ maxEntregas: 0 }));
});
