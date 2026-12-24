const BULBS = ["#f6d34a", "#e85d4c", "#7dcea0", "#f3e6c4", "#f0b429", "#ef7d6a"];

export function FestiveChrome() {
  return (
    <div className="festive-chrome" aria-hidden="true">
      <div className="fairy-lights">
        {Array.from({ length: 22 }, (_, index) => (
          <span key={index} className="bulb" style={{ background: BULBS[index % BULBS.length] }} />
        ))}
      </div>
      <div className="snow">
        {Array.from({ length: 28 }, (_, index) => (
          <span
            key={index}
            style={{
              left: `${(index * 17) % 100}%`,
              animationDelay: `${(index % 9) * 0.7}s`,
              animationDuration: `${8 + (index % 6)}s`,
              width: `${4 + (index % 4)}px`,
              height: `${4 + (index % 4)}px`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
