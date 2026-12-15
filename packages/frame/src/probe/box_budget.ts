export function checkBoxEntry(count: number): void {
  if (count > 64) throw "limit";
}

export function boxListBudget(): (count: number) => void {
  let total = 0;
  return (count) => {
    total += count;
    if (total > 8192) throw "limit";
  };
}
