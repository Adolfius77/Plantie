import { usePlantieData } from "./hooks/usePlantieData";
import { usePlantiConfig } from "./hooks/usePlantiConfig";

const FRASES: Record<string, string> = {
  Feliz: "Todo bien pa",
  Sedienta: "Tengo sed, dame agua",
  Acalorada: "Hace calor, dame agua",
  "Con sueno": "Tengo sueño, dejame dormir",
};

export default function App() {
  return (
    <div className="App">
      <header className="encabezado">
        <h1>Plantie</h1>
      </header>
      <main className="rejilla">
        <section className="panel">
          <h2>Estados de la planta</h2>
        </section>

        <div className="columna">
          
        </div>
      </main>
    </div>
  );
}
