import { criarFila, esperaEntreTentativas } from "../src/queue.js";

const fila = criarFila({ tempoVisibilidadeMs: 30_000, maxEntregas: 3 });

fila.publicar({ tipo: "pedido-criado", pedido: 42 }, { chave: "pedido-42" });
fila.publicar({ tipo: "pedido-criado", pedido: 42 }, { chave: "pedido-42" }); // duplicada, recusada
fila.publicar({ tipo: "email-boas-vindas", pedido: 42 }, { atrasoMs: 60_000 });

const mensagem = fila.receber();
console.log("recebida:", mensagem.corpo, "entrega", mensagem.entregas);

// Trabalho concluído: confirmar remove a mensagem da fila.
fila.confirmar(mensagem.recibo);

console.log("espera antes da segunda tentativa (ms):", esperaEntreTentativas(2));
console.log("tamanho:", fila.tamanho());
console.log("estatísticas:", fila.estatisticas());
