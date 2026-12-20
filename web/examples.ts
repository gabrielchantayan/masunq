import population from "./samples/population.html?raw";
import pipeline from "./samples/pipeline.html?raw";
import storage from "./samples/storage.html?raw";
import queries from "./samples/queries.html?raw";
import cache from "./samples/cache.html?raw";
import loan from "./samples/loan.html?raw";

export const examples = [
  { title: "US population by state", body: population },
  { title: "From MCP to Live", body: pipeline },
  { title: "FLAC storage calculator", body: storage },
  { title: "Latest row per group in PostgreSQL", body: queries },
  { title: "HTTP caching rules", body: cache },
  { title: "Mortgage amortization", body: loan },
];
