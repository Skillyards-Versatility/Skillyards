export default {
  name: 'programInfo',
  title: 'Program Fees & Batches',
  type: 'document',
  fields: [
    {
      name: 'programKey',
      title: 'Program Key',
      type: 'string',
      options: {
        list: [
          { title: 'BCA (bca)', value: 'bca' },
          { title: 'BBA (bba)', value: 'bba' },
          { title: 'Full-Stack Web Dev (fullstack)', value: 'fullstack' },
          { title: 'Digital Marketing (digitalmarketing)', value: 'digitalmarketing' },
        ],
      },
      validation: (Rule) => Rule.required(),
    },
    {
      name: 'duration',
      title: 'Duration',
      type: 'string',
      description: 'e.g., 3 Years Duration, 6 Months',
    },
    {
      name: 'monthlyFee',
      title: 'Monthly / Starting Fee',
      type: 'string',
      description: 'e.g., Starting from ₹5k/month',
    },
    {
      name: 'fullFee',
      title: 'Full Program Fee',
      type: 'string',
      description: 'e.g., ₹50,000',
    },
    {
      name: 'emiNote',
      title: 'EMI / Installment Note',
      type: 'string',
      initialValue: 'EMI/installment options available',
    },
    {
      name: 'nextBatch',
      title: 'Next Batch Start Date',
      type: 'string',
      description: 'e.g., August 2026',
    },
    {
      name: 'seatsInfo',
      title: 'Seats / Batch Size Info',
      type: 'string',
      description: 'e.g., 35 seats, Max 20 students per batch',
    },
  ],
  preview: {
    select: {
      title: 'programKey',
      subtitle: 'monthlyFee',
    },
  },
}
