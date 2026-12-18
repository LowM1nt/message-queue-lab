// Simulador da página. Mesma regra de src/queue.js, em versão curta:
// receber esconde a mensagem, confirmar remove, sem confirmação ela
// volta depois do tempo de visibilidade e, ao esgotar as entregas,
// vai para a fila de mensagens mortas.

const $ = (id) => document.getElementById(id);

// Aleatório com semente fixa: a simulação é reproduzível ao mexer nos controles.
function aleatorioComSemente(semente) {
  let estado = semente;
  return () => {
    estado = (estado * 1103515245 + 12345) % 2147483648;
    return estado / 2147483648;
  };
}

function simular() {
  const total = Number($("total").value);
  const falha = Number($("falha").value) / 100;
  const maximo = Number($("maximo").value);
  const visibilidade = Number($("visibilidade").value);
  $("total-valor").textContent = String(total);
  $("falha-valor").textContent = `${$("falha").value}%`;
  $("max-valor").textContent = String(maximo);
  $("vis-valor").textContent = `${visibilidade} segundos`;

  const sorteio = aleatorioComSemente(42);
  const fila = Array.from({ length: total }, (_, i) => ({ id: i + 1, entregas: 0 }));
  const linhas = [];
  let confirmadas = 0;
  let reentregas = 0;
  let mortas = 0;
  let esperaTotal = 0;

  while (fila.length > 0 && linhas.length < 60) {
    const mensagem = fila.shift();
    mensagem.entregas += 1;
    if (mensagem.entregas > 1) reentregas += 1;
    if (sorteio() >= falha) {
      confirmadas += 1;
      linhas.push({ classe: "ok", texto: `Mensagem ${mensagem.id}: entrega ${mensagem.entregas} concluída e confirmada.` });
    } else if (mensagem.entregas >= maximo) {
      mortas += 1;
      linhas.push({ classe: "bloqueada", texto: `Mensagem ${mensagem.id}: falhou na entrega ${mensagem.entregas} e foi para a fila de mensagens mortas.` });
    } else {
      esperaTotal += visibilidade;
      fila.push(mensagem);
      linhas.push({ classe: "", texto: `Mensagem ${mensagem.id}: entrega ${mensagem.entregas} sem confirmação, volta em ${visibilidade} segundos.` });
    }
  }

  $("passos").innerHTML = linhas
    .map((l) => `<div class="linha-log ${l.classe}"><span class="ponto" style="background:currentColor"></span>${l.texto}</div>`)
    .join("");
  $("resumo").innerHTML =
    `De <strong>${total} mensagens</strong>, <strong>${confirmadas}</strong> foram confirmadas, ` +
    `<strong>${reentregas}</strong> entregas foram repetições e <strong>${mortas}</strong> terminaram ` +
    `na fila de mensagens mortas. O tempo somado de espera por visibilidade foi de <strong>${esperaTotal} segundos</strong>.`;
}

function esperas() {
  const base = Number($("base").value);
  const teto = Number($("teto").value);
  $("base-valor").textContent = base === 1 ? "1 segundo" : `${base} segundos`;
  $("teto-valor").textContent = `${teto} segundos`;
  const valores = [1, 2, 3, 4, 5, 6].map((tentativa) =>
    Math.min(teto, base * 2 ** (tentativa - 1)));
  $("esperas").innerHTML = valores
    .map((segundos, i) => `
      <div class="barra-linha">
        <span>Nova tentativa ${i + 1}</span>
        <div class="barra"><div style="width:${Math.round((segundos / teto) * 100)}%"></div></div>
        <span>${segundos} s</span>
      </div>`)
    .join("");
}

for (const id of ["total", "falha", "maximo", "visibilidade"]) {
  $(id).addEventListener("input", simular);
}
for (const id of ["base", "teto"]) {
  $(id).addEventListener("input", esperas);
}
simular();
esperas();
