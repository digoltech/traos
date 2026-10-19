import { Prisma } from "@prisma/client";

export function isTransactionConflict(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  const adapter = error.meta?.driverAdapterError as
    { cause?: { originalCode?: string; kind?: string } } | undefined;
  const databaseCode = error.meta?.code ?? adapter?.cause?.originalCode;
  return (
    error.code === "P2034" ||
    (error.code === "P2010" &&
      ["40001", "40P01"].includes(String(databaseCode)))
  );
}
