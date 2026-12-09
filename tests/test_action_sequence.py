import copy,json,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from contract import make_shot,SECTION_KEYS
from action_plan import validate_plan,plan_confirmed
from test_contract import workspace
from generation import validate_context_source
from llm_runtime import AuthoringService
from types import SimpleNamespace

class ActionPlanTests(unittest.TestCase):
 def planned(self):
  w=workspace();s=w['shots'][0];s['action_plan']={'starting_state':'Blue left, red right.','beats':['Blue: Punches toward red.','Red: Redirects and advances.'],'ending_state':'Red advances.'};return w,s
 def test_confirmation_and_stale_after_reference_or_beat_edit(self):
  w,s=self.planned();shot=make_shot(json.dumps(w));self.assertFalse(shot['action_plan_confirmed'])
  s['action_plan_basis']=copy.deepcopy(shot['inputs']);self.assertTrue(make_shot(json.dumps(w))['action_plan_confirmed'])
  s['action_plan']['beats'][0]='Both stand.';self.assertFalse(make_shot(json.dumps(w))['action_plan_confirmed'])
 def test_current_prompt_cannot_bypass_unconfirmed_plan(self):
  w,s=self.planned();s['prompt_sections']={k:'None'for k in SECTION_KEYS};s['prompt_sections']['summary']='<Picture 1> <Picture 2>'
  s['prompt_basis']=make_shot(json.dumps(w))['inputs'];self.assertFalse(make_shot(json.dumps(w))['prompt_ready'])
  s['action_plan_basis']=copy.deepcopy(s['prompt_basis']);self.assertTrue(make_shot(json.dumps(w))['prompt_ready'])
  w['assets'][0]['description']='New clothing';self.assertFalse(make_shot(json.dumps(w))['action_plan_confirmed'])
 def test_invalid_plan_is_rejected(self):
  for beats in [[],[''],['one',7],'not a list']:
   with self.assertRaises(ValueError):validate_plan({'starting_state':'Start','beats':beats,'ending_state':'End'})
 def test_video_filename_is_not_a_motion_context_connection(self):
  graph={'1':{'class_type':'LoadVideo','inputs':{'file':'clip.mp4'}},'2':{'class_type':'GetVideoComponents','inputs':{'video':['1',0]}},'3':{'class_type':'MiniMaxH3AddGuide','inputs':{'image':['2',0]}}}
  validate_context_source(graph,{'mode':'external_workflow','source_node_id':'1','starting_state':'Blue presses.'})
  with self.assertRaises(ValueError):validate_context_source({'1':graph['1']},{'mode':'external_workflow','source_node_id':'1'})
  with self.assertRaises(ValueError):validate_context_source(graph,{'mode':'external_workflow','source_node_id':'99'})
  with self.assertRaises(ValueError):validate_context_source(graph,{'mode':'external_workflow','source_node_id':''})
  with self.assertRaises(ValueError):validate_context_source(graph,{'mode':'external_workflow','source_node_id':'1','starting_state':''})
 def test_refine_uses_saved_descriptions_and_write_requires_confirmation(self):
  w,s=self.planned();calls=[]
  def complete(stage,instructions,payload,**kwargs):
   calls.append((stage,payload,kwargs));return {'value':kwargs['validate'](s['action_plan']),'timing':{}}
  service=AuthoringService(SimpleNamespace(complete_json=complete))
  result=service.refine_action_sequence(w,'Keep it continuous')
  self.assertEqual(result['action_plan'],s['action_plan']);self.assertEqual(calls[0][0],'action_sequence')
  self.assertFalse(calls[0][1]['reference_evidence']['image_pixels_in_this_request'])
  self.assertNotIn('image_url',calls[0][2])
  with self.assertRaisesRegex(ValueError,'Confirm'):service.write_prompt(w)
 def test_confirmed_plan_reaches_prompt_writer_without_media_pixels(self):
  w,s=self.planned();s['action_plan_basis']=copy.deepcopy(make_shot(json.dumps(w))['inputs']);calls=[]
  def complete(stage,instructions,payload,**kwargs):
   calls.append((instructions,payload));sections={k:'None'for k in SECTION_KEYS};sections['subject_definitions']='<Picture 1> <Picture 2>'
   return {'value':kwargs['validate'](sections),'timing':{}}
  AuthoringService(SimpleNamespace(complete_json=complete)).write_prompt(w)
  instructions,payload=calls[0]
  self.assertIn('approved_action_plan',instructions)
  self.assertEqual(payload['approved_action_plan'],s['action_plan'])
  self.assertFalse(payload['reference_evidence']['image_pixels_in_this_request'])

if __name__=='__main__':unittest.main()
