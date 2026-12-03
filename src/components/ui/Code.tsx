export function Code({ children }: { children: string }) {
  return (
    <div className="w-full overflow-auto rounded-lg border border-gray-200 bg-gray-900 p-4 text-sm font-mono text-gray-300">
      {children.split("\n").map((line, i) => (
        <div key={i} className="line">
          {line}
        </div>
      ))}
    </div>
  );
}