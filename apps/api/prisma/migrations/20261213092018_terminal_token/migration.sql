/*
  Warnings:

  - Added the required column `tokenHash` to the `TerminalSession` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TerminalSession" ADD COLUMN     "tokenHash" TEXT NOT NULL;
