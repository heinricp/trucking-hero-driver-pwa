/** @vitest-environment happy-dom */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import QueueUpdateModal from '../../components/QueueUpdateModal.vue'

describe('QueueUpdateModal.vue', () => {
  it('should NOT have a selected position if currentQueue is empty', () => {
    const wrapper = mount(QueueUpdateModal, {
      props: {
        show: true,
        currentQueue: '',
        type: 'Pickup'
      }
    })

    const activeButtons = wrapper.findAll('.queue-btn.active')
    expect(activeButtons.length).toBe(0)

    const updateButton = wrapper.find('.btn-save')
    expect(updateButton.attributes('disabled')).toBeDefined()
  })

  it('should have a selected position if currentQueue is set', () => {
    const wrapper = mount(QueueUpdateModal, {
      props: {
        show: true,
        currentQueue: '5',
        type: 'Pickup'
      }
    })

    const activeButtons = wrapper.findAll('.queue-btn.active')
    expect(activeButtons.length).toBe(1)
    expect(activeButtons[0].text()).toContain('5')

    const updateButton = wrapper.find('.btn-save')
    expect(updateButton.attributes('disabled')).toBeUndefined()
  })

  it('should NOT default to 10+ if currentQueue is empty', () => {
    const wrapper = mount(QueueUpdateModal, {
      props: {
        show: true,
        currentQueue: '',
        type: 'Pickup'
      }
    })

    const tenPlusButton = wrapper.findAll('.queue-btn').find(b => b.text().includes('10+'))
    expect(tenPlusButton?.classes()).not.toContain('active')
    expect(tenPlusButton?.classes()).not.toContain('is-current')
    expect(tenPlusButton?.text()).not.toContain('Current')
  })
})
