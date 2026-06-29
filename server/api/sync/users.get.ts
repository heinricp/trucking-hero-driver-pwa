export default defineEventHandler(async (event) => {
    const { userId, clientId, clientName } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        if (!clientName) {
            return { users: [] }
        }

        const escapedClientName = clientName.replace(/'/g, "''")
        
        const filterFormula = `AND(` +
            `{Trucking hero clients} = '${escapedClientName}', ` +
            `{Active user status} = 'Active'` +
        `)`

        const usersResponse: any = await fetchTable('Users', {
            filterByFormula: filterFormula,
            fields: ['Username', 'Trucking hero clients']
        })

        return {
            users: usersResponse.records.map((r: any) => ({
                id: r.id,
                name: r.fields['Username'] || 'Unknown',
                truckingHeroClientId: Array.isArray(r.fields['Trucking hero clients']) ? r.fields['Trucking hero clients'] : [r.fields['Trucking hero clients']],
                updatedAt: Date.now()
            }))
        }
    } catch (e: any) {
        throw createError({
            statusCode: e.statusCode || 500,
            statusMessage: e.statusMessage || 'Failed to fetch users from Airtable'
        })
    }
})
