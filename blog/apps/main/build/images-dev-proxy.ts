import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { Connect, Plugin } from "vite-plus";

const IMAGE_PATH_PREFIX = "/images/";
const DROPPED_HEADERS = new Set(["content-encoding", "content-length", "transfer-encoding"]);

function forwardImages(origin: string): Connect.NextHandleFunction {
  return (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
    const { pathname, search } = new URL(req.url ?? "/", "http://localhost");
    if (!pathname.startsWith(IMAGE_PATH_PREFIX)) {
      next();
      return;
    }
    const target = new URL(`${pathname}${search}`, origin);
    if (target.origin !== origin) {
      next();
      return;
    }
    fetch(target)
      .then((upstream) => {
        res.statusCode = upstream.status;
        upstream.headers.forEach((value, key) => {
          if (!DROPPED_HEADERS.has(key)) res.setHeader(key, value);
        });
        if (!upstream.body) {
          res.end();
          return;
        }
        return pipeline(Readable.fromWeb(upstream.body), res);
      })
      .catch(next);
  };
}

export function imagesDevProxy(origin: string): Plugin {
  const handler = forwardImages(new URL(origin).origin);
  return {
    name: "blog-images-dev-proxy",
    enforce: "pre",
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}
