import { readFileSync } from "node:fs";
import Hero from "./Hero";
import Story from "./Story";
import Lab from "./Lab";

export default function Home() {
  return <main>
    <Hero />
    <Story />
    <Lab sample={readFileSync("../data/sample_sales_dirty.csv", "utf8")} />
  </main>;
}
