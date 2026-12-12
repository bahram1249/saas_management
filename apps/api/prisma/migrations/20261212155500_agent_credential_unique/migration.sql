-- Enforce globally unique active credential lookup.
CREATE UNIQUE INDEX "ServerAgent_credentialHash_key" ON "ServerAgent"("credentialHash");
