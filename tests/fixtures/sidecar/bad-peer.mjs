process.stdin.once("data", () => {
  process.stdout.write(
    '\x1e{"event":"diagnostic","params":{"message":"early"}}\n',
  );
});
