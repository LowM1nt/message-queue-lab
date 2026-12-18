// Laboratório de filas de mensagens.
//
// Modelo mínimo de uma fila com entrega "pelo menos uma vez":
// - publicar coloca a mensagem na fila, com atraso opcional;
// - receber entrega a mensagem e a esconde dos outros consumidores
//   durante o tempo de visibilidade;
// - confirmar (ack) remove a mensagem de vez;
// - se ninguém confirmar dentro do tempo de visibilidade, a mensagem
//   volta a ficar visível e pode ser entregue de novo;
// - depois do número máximo de entregas, a mensagem vai para a fila
//   de mensagens mortas, com o motivo registrado;
// - a mesma chave de deduplicação dentro da janela não entra duas vezes.
//
// O relógio é injetável para os testes não dependerem de espera real.

export function criarFila(opcoes = {}) {
  const {
    tempoVisibilidadeMs = 30_000,
    maxEntregas = 3,
    janelaDedupeMs = 60_000,
    agora = () => Date.now(),
  } = opcoes;

  if (!(tempoVisibilidadeMs > 0)) throw new Error("tempoVisibilidadeMs precisa ser positivo");
  if (!(maxEntregas >= 1)) throw new Error("maxEntregas precisa ser pelo menos 1");

  let sequencia = 0;
  const mensagens = []; // { id, corpo, chave, visivelEm, entregas, recibo }
  const mortas = []; // { id, corpo, entregas, motivo, em }
  const chavesVistas = new Map(); // chave -> instante da primeira publicação
  const estatisticas = { publicadas: 0, duplicadas: 0, entregues: 0, confirmadas: 0, reentregues: 0, mortas: 0 };

  function publicar(corpo, { chave = null, atrasoMs = 0 } = {}) {
    const instante = agora();
    if (chave !== null) {
      const primeira = chavesVistas.get(chave);
      if (primeira !== undefined && instante - primeira < janelaDedupeMs) {
        estatisticas.duplicadas += 1;
        return { aceita: false, motivo: "duplicada", chave };
      }
      chavesVistas.set(chave, instante);
    }
    sequencia += 1;
    const mensagem = {
      id: `msg-${sequencia}`,
      corpo,
      chave,
      visivelEm: instante + Math.max(0, atrasoMs),
      entregas: 0,
      recibo: null,
    };
    mensagens.push(mensagem);
    estatisticas.publicadas += 1;
    return { aceita: true, id: mensagem.id };
  }

  // Move para a fila de mortas quem já esgotou as entregas e voltou a ficar visível.
  function recolherMortas(instante) {
    for (let i = mensagens.length - 1; i >= 0; i -= 1) {
      const m = mensagens[i];
      if (m.entregas >= maxEntregas && m.visivelEm <= instante) {
        mensagens.splice(i, 1);
        mortas.push({
          id: m.id,
          corpo: m.corpo,
          entregas: m.entregas,
          motivo: `sem confirmação após ${m.entregas} entregas`,
          em: instante,
        });
        estatisticas.mortas += 1;
      }
    }
  }

  function receber() {
    const instante = agora();
    recolherMortas(instante);
    const mensagem = mensagens.find((m) => m.visivelEm <= instante);
    if (!mensagem) return null;
    mensagem.entregas += 1;
    mensagem.visivelEm = instante + tempoVisibilidadeMs;
    mensagem.recibo = `${mensagem.id}:${mensagem.entregas}`;
    estatisticas.entregues += 1;
    if (mensagem.entregas > 1) estatisticas.reentregues += 1;
    return {
      id: mensagem.id,
      corpo: mensagem.corpo,
      entregas: mensagem.entregas,
      recibo: mensagem.recibo,
    };
  }

  function confirmar(recibo) {
    const indice = mensagens.findIndex((m) => m.recibo === recibo);
    if (indice === -1) return false;
    mensagens.splice(indice, 1);
    estatisticas.confirmadas += 1;
    return true;
  }

  // Devolve a mensagem para a fila já, sem esperar o tempo de visibilidade.
  // Com atraso, ela só volta a aparecer depois desse tempo (nova tentativa espaçada).
  function devolver(recibo, { atrasoMs = 0 } = {}) {
    const mensagem = mensagens.find((m) => m.recibo === recibo);
    if (!mensagem) return false;
    mensagem.recibo = null;
    mensagem.visivelEm = agora() + Math.max(0, atrasoMs);
    return true;
  }

  function tamanho() {
    const instante = agora();
    recolherMortas(instante);
    return {
      aguardando: mensagens.filter((m) => m.visivelEm <= instante).length,
      emProcessamento: mensagens.filter((m) => m.visivelEm > instante && m.recibo !== null).length,
      agendadas: mensagens.filter((m) => m.visivelEm > instante && m.recibo === null).length,
      mortas: mortas.length,
    };
  }

  return {
    publicar,
    receber,
    confirmar,
    devolver,
    tamanho,
    mortas: () => mortas.map((m) => ({ ...m })),
    estatisticas: () => ({ ...estatisticas }),
  };
}

// Espera antes da próxima tentativa: dobra a cada entrega, com teto.
export function esperaEntreTentativas(entregas, { baseMs = 1_000, tetoMs = 60_000 } = {}) {
  if (entregas < 1) return 0;
  return Math.min(tetoMs, baseMs * 2 ** (entregas - 1));
}
