#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/4e29640e73aa3ad80f7c085e878b4f02fe1ea02b46acaf8a6ff7260ac9909850/contract';
import endContract from '../../snapshots/4e29640e73aa3ad80f7c085e878b4f02fe1ea02b46acaf8a6ff7260ac9909850/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/58b945b16f5414bae64ae723808675651cc3c99fb5c13e6f9ea7f374f3747290/contract';
import startContract from '../../snapshots/58b945b16f5414bae64ae723808675651cc3c99fb5c13e6f9ea7f374f3747290/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumnWithTemporaryDefault({
        schema: 'public',
        table: 'User',
        column: 'age',
        type: 'int4',
        temporaryDefault: sql`0`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
