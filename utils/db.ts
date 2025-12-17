import Dexie, { type Table } from 'dexie';

export interface User {
    id: string;
    name: string;
    email: string;
}

export class TruckingHeroDB extends Dexie {
    users!: Table<User>;

    constructor() {
        super('TruckingHeroDB');
        this.version(1).stores({
            users: 'id, email' // Primary key and indexed props
        });
    }
}

// Only initialize on client to avoid SSR issues
export const db = process.client ? new TruckingHeroDB() : {} as any;
