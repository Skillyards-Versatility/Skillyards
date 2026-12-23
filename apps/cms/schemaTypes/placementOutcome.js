export default {
  name: 'placementOutcome',
  title: 'Placement Stats & Stories',
  type: 'document',
  fields: [
    {
      name: 'key',
      title: 'Section Key',
      type: 'string',
      options: {
        list: [
          { title: 'General / Programs (default)', value: 'default' },
          { title: 'On-Job Degree (ojd)', value: 'ojd' },
          { title: 'Full-Stack Dev (fsd)', value: 'fsd' },
          { title: 'Digital Marketing (dgm)', value: 'dgm' },
        ],
      },
      initialValue: 'default',
      validation: (Rule) => Rule.required(),
    },
    {
      name: 'stats',
      title: 'Placement Stat Cards',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            { name: 'value', title: 'Stat Value', type: 'string', description: 'e.g., ₹4.5 LPA, 180+' },
            { name: 'label', title: 'Stat Label', type: 'string', description: 'e.g., Average Starting Package' },
          ],
        },
      ],
    },
    {
      name: 'alumni',
      title: 'Alumni Placement Stories',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            { name: 'name', title: 'Student Name', type: 'string' },
            { name: 'background', title: 'Program & Year', type: 'string' },
            { name: 'role', title: 'Job Role', type: 'string' },
            { name: 'company', title: 'Company', type: 'string' },
            { name: 'package', title: 'Package', type: 'string', description: 'e.g., ₹4.2 LPA' },
            { name: 'quote', title: 'Testimonial Quote', type: 'text', rows: 3 },
          ],
        },
      ],
    },
  ],
  preview: {
    select: {
      title: 'key',
    },
  },
}
