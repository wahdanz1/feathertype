import { createParseService, type ParseRequest } from './protocol';

const receive = createParseService((result) => self.postMessage(result));
self.onmessage = (event: MessageEvent<ParseRequest>) => receive(event.data);
