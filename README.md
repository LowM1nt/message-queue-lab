# Laboratório de Filas de Mensagens

Projeto pessoal de estudo sobre o comportamento básico de uma fila de
mensagens com entrega pelo menos uma vez: publicar, receber, confirmar,
reentregar depois do tempo de visibilidade e separar mensagens mortas.

**Demonstração:** https://lowm1nt.github.io/message-queue-lab/

## O que ele faz

- `publicar(corpo, { chave, atrasoMs })` coloca a mensagem na fila. A mesma
  chave de deduplicação dentro da janela não entra duas vezes, e o atraso
  agenda a primeira aparição.
- `receber()` entrega a próxima mensagem visível e a esconde dos outros
  consumidores durante o tempo de visibilidade, devolvendo um recibo.
- `confirmar(recibo)` remove a mensagem de vez. Recibo de uma entrega
  antiga não confirma depois de uma nova entrega.
- Sem confirmação dentro do tempo de visibilidade, a mensagem volta a
  ficar visível e é entregue de novo.
- Depois do número máximo de entregas, a mensagem vai para a fila de
  mensagens mortas, com o motivo registrado.
- `devolver(recibo, { atrasoMs })` devolve a mensagem já, espaçando a
  próxima tentativa.
- `esperaEntreTentativas(entregas)` calcula a espera dobrando a cada
  tentativa, com teto.

O relógio é injetável (`agora`), então os testes controlam o tempo sem
espera real.

## Como rodar

```bash
npm test          # 12 testes, runner nativo do Node.js
node examples/uso.js
```

A página em `web/` é estática: abra `web/index.html` no navegador ou
acesse a demonstração publicada no GitHub Pages.

## O que foi aprendido

- Confirmar antes de concluir o trabalho transforma falha em perda
  silenciosa. A confirmação vem depois do efeito, nunca antes.
- Entrega pelo menos uma vez significa que a mesma mensagem pode chegar
  duas vezes. O consumidor precisa ser idempotente.
- Tempo de visibilidade curto demais gera reentrega de mensagem que ainda
  está sendo processada. Longo demais atrasa a recuperação de uma falha.
- Mensagem que sempre falha não pode travar a fila: limite de entregas e
  fila de mensagens mortas com motivo registrado.
- Espaçar a nova tentativa evita rajada contra o serviço que já falhou.

## Estrutura

```text
src/queue.js        lógica pura da fila
tests/queue.test.js testes automatizados
examples/uso.js     exemplo de uso
web/                página de demonstração (padrão visual Releasy, destaque índigo)
```
