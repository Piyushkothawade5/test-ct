'use client'

import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Col, Form, InputNumber, Row, Select, Typography } from 'antd'
import type { ReferenceOptions } from '@/lib/items/types'

type Props = {
  index: number
  segment: string
  swgGauges: ReferenceOptions['swgGauges']
  /** Absolute form path of the windings list, e.g. ['cores', 0, 'windings']. */
  basePath: (string | number)[]
}

export function WindingSegmentFields({ index, segment, swgGauges, basePath }: Props) {
  const form = Form.useFormInstance()
  const swgOptions = swgGauges.map((g) => ({ value: g.gauge, label: `${g.gauge} SWG (${Number(g.diameterMm)} mm)` }))

  return (
    <section aria-labelledby={`${basePath.join("-")}-${index}-title`} className="flex flex-col gap-2 rounded-md border border-gray-4 p-3">
      <Typography.Title level={5} id={`${basePath.join("-")}-${index}-title`} className="!m-0">
        {segment}
      </Typography.Title>
      <Form.Item name={[index, 'segment']} hidden>
        <input />
      </Form.Item>
      <Row gutter={12}>
        <Col xs={24} md={6}>
          <Form.Item
            name={[index, 'turns']}
            label="Turns"
            dependencies={[[...basePath, index, 'conductors']]}
            rules={[
              {
                validator: async (_, value) => {
                  const conductors = form.getFieldValue([...basePath, index, 'conductors']) ?? []
                  if (conductors.length && (value === null || value === undefined)) {
                    throw new Error('Enter turns for this segment')
                  }
                },
              },
            ]}
            extra="Leave empty if the segment is unused"
          >
            <InputNumber min={1} max={100000} precision={0} className="w-full" placeholder="—" />
          </Form.Item>
        </Col>
        <Col xs={24} md={18}>
          <Form.List
            name={[index, 'conductors']}
            rules={[
              {
                validator: async (_, conductors) => {
                  const turns = form.getFieldValue([...basePath, index, 'turns'])
                  if (turns && !conductors?.length) throw new Error('Add at least one conductor')
                },
              },
            ]}
          >
            {(fields, { add, remove }, { errors }) => (
              <div className="flex flex-col gap-2">
                <Typography.Text type="secondary" className="text-sm">
                  Conductors
                </Typography.Text>
                {fields.map((field, i) => (
                  <div key={field.key} className="flex items-start gap-2">
                    <Form.Item
                      name={[field.name, 'swg']}
                      label={`Conductor ${i + 1} SWG`}
                      rules={[{ required: true, message: 'Select SWG' }]}
                      className="!mb-2 min-w-0 flex-1"
                    >
                      <Select showSearch optionFilterProp="label" placeholder="SWG" options={swgOptions} />
                    </Form.Item>
                    <Form.Item
                      name={[field.name, 'quantity']}
                      label="Qty"
                      rules={[{ required: true, message: 'Required' }]}
                      className="!mb-2 w-24"
                    >
                      <InputNumber min={1} max={100} precision={0} className="w-full" />
                    </Form.Item>
                    <Button
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      className="mt-7"
                      onClick={() => remove(field.name)}
                      aria-label={`Remove conductor ${i + 1} from ${segment}`}
                    />
                  </div>
                ))}
                <Form.ErrorList errors={errors} />
                {fields.length < 10 && (
                  <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ quantity: 1 })} className="self-start">
                    Add conductor
                  </Button>
                )}
              </div>
            )}
          </Form.List>
        </Col>
      </Row>
    </section>
  )
}
