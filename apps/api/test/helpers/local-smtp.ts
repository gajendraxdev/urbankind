import { createServer } from "node:net";

/** A loopback-only SMTP peer. No message can reach a real recipient. */
export async function localSmtp() {
  const messages: string[] = [];
  const behavior = { reject: false };
  const server = createServer((socket) => {
    socket.write("220 fixture ESMTP\r\n");
    let buffer = "",
      data = false,
      message = "";
    socket.on("error", () => {});
    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      let end;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data) {
          if (line === ".") {
            messages.push(message);
            message = "";
            data = false;
            socket.write("250 Accepted\r\n");
          } else message += (line.startsWith("..") ? line.slice(1) : line) + "\n";
        } else if (/^(EHLO|HELO)/.test(line)) socket.write("250-fixture\r\n250 SIZE 5000000\r\n");
        else if (/^RCPT TO/.test(line) && behavior.reject) socket.write("550 Rejected\r\n");
        else if (/^DATA/.test(line)) {
          data = true;
          socket.write("354 End with dot\r\n");
        } else if (/^QUIT/.test(line)) socket.end("221 Bye\r\n");
        else socket.write("250 OK\r\n");
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    messages,
    behavior,
    port: (server.address() as { port: number }).port,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
