export default defineEventHandler(async (event) => {
    const { clientName } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        const escapedClientName = clientName.replace(/'/g, "''")
        const filterFormula = "AND(" +
            "{Active status} = 'Active', " +
            "{Expense type} = 'Ad-hoc Driver', " +
            "SEARCH('" + escapedClientName + "', {Trucking hero clients} & \"\")" +
        ")"

        const response: any = await fetchTable('List of Truck Expenses', {
            filterByFormula: filterFormula
        })

        return {
            truckExpenses: response.records.map((r: any) => ({
                id: r.id,
                name: r.fields['Expense'],
                expenseType: r.fields['Expense type'],
                activeStatus: r.fields['Active status'],
                maxAmount: r.fields['Maximum transaction amount (Rands)'],
                truckingHeroClientId: r.fields['Trucking hero clients'],
                updatedAt: Date.now()
            }))
        }
    } catch (e: any) {
        console.error('Fetch truck expenses error:', e)
        throw createError({
            statusCode: 500,
            statusMessage: 'Failed to fetch truck expenses from Airtable'
        })
    }
})
